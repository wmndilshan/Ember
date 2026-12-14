import { type NextRequest, NextResponse } from "next/server";
import { startWorkflowRun } from "@/engine/start";
import { jsonError, resolveTrigger } from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";

export async function POST(request: NextRequest) {
  try {
    const trigger = await resolveTrigger(
      new URL(request.url).searchParams.get("workflowId"),
      NodeType.GOOGLE_FORM_TRIGGER,
    );
    if ("error" in trigger) return trigger.error;

    const body = await request.json();

    await startWorkflowRun({
      mode: "webhook",
      workflowId: trigger.workflowId,
      triggerType: NodeType.GOOGLE_FORM_TRIGGER,
      initialData: {
        googleForm: {
          formId: body.formId,
          formTitle: body.formTitle,
          responseId: body.responseId,
          timestamp: body.timestamp,
          respondentEmail: body.respondentEmail,
          responses: body.responses,
          raw: body,
        },
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Google form webhook error:", error);
    return jsonError("Failed to process Google Form submission", 500);
  }
}
