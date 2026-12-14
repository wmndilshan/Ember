import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { runWorkflowBuilderChatStream } from "@/features/chat/builder";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    workflowId?: string;
    threadId?: string;
    message?: string;
    providerConfig?: {
      provider?: "openai" | "gemini" | "deepseek" | "groq" | "openrouter" | "ollama";
      model?: string;
      apiKey?: string;
      baseURL?: string;
      temperature?: number;
    };
    resumeDecision?: unknown;
    resumePayload?: Record<string, unknown>;
    hitlMessageId?: string;
  };

  const workflowId = body.workflowId?.trim();
  if (!workflowId) {
    return NextResponse.json({ error: "workflowId is required" }, { status: 400 });
  }

  // Verify ownership
  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId: session.user.id },
  });
  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  }

  const encoder = new TextEncoder();
  const abortController = new AbortController();

  request.signal.addEventListener("abort", () => {
    abortController.abort();
  });

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const generator = runWorkflowBuilderChatStream({
          workflowId,
          userId: session.user.id,
          threadId: body.threadId,
          message: body.message,
          providerConfig: body.providerConfig,
          resumeDecision: body.resumeDecision,
          resumePayload: body.resumePayload,
          hitlMessageId: body.hitlMessageId,
          signal: abortController.signal,
        });

        for await (const chunk of generator) {
          const payload = `event: ${chunk.event}\ndata: ${JSON.stringify(chunk.data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        }

        controller.close();
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        const payload = `event: error\ndata: ${JSON.stringify({ error: errorMsg })}\n\n`;
        controller.enqueue(encoder.encode(payload));
        controller.close();
      }
    },
    cancel() {
      abortController.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

