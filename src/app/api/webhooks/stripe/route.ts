import { type NextRequest, NextResponse } from "next/server";
import { startWorkflowRun } from "@/engine/start";
import {
  jsonError,
  resolveTrigger,
  verifyStripeSignature,
} from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";

export async function POST(request: NextRequest) {
  try {
    const trigger = await resolveTrigger(
      new URL(request.url).searchParams.get("workflowId"),
      NodeType.STRIPE_TRIGGER,
    );
    if ("error" in trigger) return trigger.error;

    const rawBody = await request.text();
    if (
      trigger.secret &&
      !verifyStripeSignature(
        rawBody,
        request.headers.get("stripe-signature"),
        trigger.secret,
      )
    ) {
      return jsonError("Invalid Stripe signature", 401);
    }

    let body: {
      id?: string;
      type?: string;
      created?: number;
      livemode?: boolean;
      data?: { object?: unknown };
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonError("Request body is not valid JSON", 400);
    }

    await startWorkflowRun({
      mode: "webhook",
      workflowId: trigger.workflowId,
      triggerType: NodeType.STRIPE_TRIGGER,
      initialData: {
        stripe: {
          eventId: body.id,
          eventType: body.type,
          timestamp: body.created,
          livemode: body.livemode,
          raw: body.data?.object,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Stripe webhook error:", error);
    return jsonError("Failed to process Stripe event", 500);
  }
}
