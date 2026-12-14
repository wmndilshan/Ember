import { type NextRequest, NextResponse } from "next/server";
import { startWorkflowRun } from "@/engine/start";
import {
  jsonError,
  resolveTrigger,
  safeEqual,
  verifyHubSignature,
} from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";
import { parseWhatsAppEvents } from "./parse";

type Secret = { appSecret?: string; verifyToken?: string };
const parseSecret = (raw?: string): Secret => {
  try {
    return raw ? (JSON.parse(raw) as Secret) : {};
  } catch {
    return {};
  }
};

/** Meta's webhook handshake: echo `hub.challenge` when the verify token matches. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const trigger = await resolveTrigger(
    url.searchParams.get("workflowId"),
    NodeType.WHATSAPP_TRIGGER,
  );
  if ("error" in trigger) return trigger.error;

  const { verifyToken } = parseSecret(trigger.secret);
  const token = url.searchParams.get("hub.verify_token") ?? "";
  if (
    url.searchParams.get("hub.mode") === "subscribe" &&
    verifyToken &&
    safeEqual(token, verifyToken)
  ) {
    return new NextResponse(url.searchParams.get("hub.challenge") ?? "", {
      status: 200,
    });
  }
  return jsonError("Verify token mismatch", 403);
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const trigger = await resolveTrigger(
      new URL(request.url).searchParams.get("workflowId"),
      NodeType.WHATSAPP_TRIGGER,
    );
    if ("error" in trigger) {
      // Meta retries (and eventually disables) webhooks that answer with errors. A workflow without a
      // WhatsApp trigger simply isn't listening, so acknowledge and say why in the logs.
      if (trigger.error?.status === 404) {
        // Still surface what Meta told us, e.g. why a message wasn't delivered.
        let summary = "";
        try {
          summary = parseWhatsAppEvents(JSON.parse(rawBody), true)
            .map((e) =>
              e.event === "status"
                ? `status=${e.status}${e.error ? ` (${e.error})` : ""}`
                : `message from ${e.from}`,
            )
            .join(", ");
        } catch {
          /* not JSON */
        }
        console.warn(
          `WhatsApp webhook received${summary ? ` [${summary}]` : ""} for a workflow without a WhatsApp trigger node. Add one and save the workflow to react to incoming messages.`,
        );
        return NextResponse.json({
          success: true,
          ignored: "workflow has no WhatsApp trigger",
        });
      }
      return trigger.error;
    }

    const { appSecret } = parseSecret(trigger.secret);
    if (
      appSecret &&
      !verifyHubSignature(
        rawBody,
        request.headers.get("x-hub-signature-256"),
        appSecret,
      )
    ) {
      return jsonError("Invalid signature", 401);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonError("Request body is not valid JSON", 400);
    }

    const events = parseWhatsAppEvents(
      payload,
      trigger.data.includeStatuses === true ||
        trigger.data.includeStatuses === "true",
    );
    await Promise.all(
      events.map((whatsapp) =>
        startWorkflowRun({
          workflowId: trigger.workflowId,
          triggerType: NodeType.WHATSAPP_TRIGGER,
          mode: "webhook",
          initialData: { whatsapp },
        }),
      ),
    );

    // Meta retries non-200 responses, so always acknowledge quickly.
    return NextResponse.json({ success: true, events: events.length });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    return jsonError("Failed to process WhatsApp event", 500);
  }
}
