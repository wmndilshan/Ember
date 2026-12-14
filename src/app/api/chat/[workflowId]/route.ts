import { type NextRequest, NextResponse } from "next/server";
import { readConfig } from "@/features/chat/server/routers";
import { MAX_MESSAGE_LENGTH, runChat } from "@/features/chat/server/run-chat";
import { safeEqual } from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";

const SESSION_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const RATE_LIMIT = 20; // messages
const RATE_WINDOW_MS = 60_000;

const hits = new Map<string, number[]>();
/** Sliding-window limiter per visitor and workflow. In-memory: fine for a single server. */
const tooManyRequests = (key: string) => {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000)
    for (const [k, v] of hits)
      if (!v.some((t) => now - t < RATE_WINDOW_MS)) hits.delete(k);
  return recent.length > RATE_LIMIT;
};

const loadPublicConfig = async (workflowId: string) => {
  const node = await prisma.node.findFirst({
    where: { workflowId, type: NodeType.CHAT_TRIGGER },
  });
  const config = node ? readConfig(node.data) : null;
  return config?.publicAccess ? config : null;
};

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/** Public chat settings. Reveals nothing unless the owner enabled public access. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> },
) {
  const { workflowId } = await params;
  const config = await loadPublicConfig(workflowId);
  if (!config) return error("This chat is not available.", 404);
  return NextResponse.json({
    welcomeMessage: config.welcomeMessage,
    suggestions: config.suggestions,
    requiresCode: !!config.accessCode,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> },
) {
  const { workflowId } = await params;
  const config = await loadPublicConfig(workflowId);
  if (!config) return error("This chat is not available.", 404);

  const body = (await request.json().catch(() => null)) as {
    message?: unknown;
    sessionId?: unknown;
    accessCode?: unknown;
  } | null;
  if (!body || typeof body.message !== "string")
    return error("Send a message.", 400);
  if (body.message.length > MAX_MESSAGE_LENGTH)
    return error(
      `Messages are limited to ${MAX_MESSAGE_LENGTH} characters.`,
      400,
    );
  if (
    typeof body.sessionId !== "string" ||
    !SESSION_PATTERN.test(body.sessionId)
  )
    return error("Invalid session.", 400);

  if (
    config.accessCode &&
    !(
      typeof body.accessCode === "string" &&
      safeEqual(body.accessCode, config.accessCode)
    )
  ) {
    return error("Incorrect access code.", 401);
  }

  const visitor =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (tooManyRequests(`${workflowId}:${visitor}`))
    return error(
      "You are sending messages too quickly. Try again in a minute.",
      429,
    );

  // Public sessions are namespaced so a visitor can never address an editor/test session.
  const result = await runChat({
    workflowId,
    sessionId: `public:${body.sessionId}`,
    text: body.message,
    mode: "webhook",
  });
  if (!result.ok) return error(result.error, 502);
  return NextResponse.json({ reply: result.reply });
}
