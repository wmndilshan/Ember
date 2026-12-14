import "server-only";
import { startWorkflowRun } from "@/engine/start";
import { NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";

export const CHAT_TIMEOUT_MS = 120_000;
export const MAX_MESSAGE_LENGTH = 4000;

export type ChatResult =
  | { ok: true; reply: string; executionId: string }
  | { ok: false; error: string; executionId?: string };

/** Turn a node's output into the text shown in the chat. */
export const pickReply = (output: unknown): string => {
  if (output === null || output === undefined) return "";
  if (typeof output === "string") return output;
  if (typeof output === "object") {
    const record = output as Record<string, unknown>;
    for (const key of [
      "text",
      "reply",
      "answer",
      "message",
      "messageContent",
    ]) {
      if (typeof record[key] === "string" && record[key])
        return record[key] as string;
    }
  }
  return JSON.stringify(output, null, 2);
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Poll the Execution row; works for both the inline and Inngest runners. */
async function waitForExecution(executionId: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const execution = await prisma.execution.findUnique({
      where: { id: executionId },
      include: {
        steps: {
          where: { status: "SUCCESS" },
          orderBy: { finishedAt: "desc" },
        },
      },
    });
    if (execution && execution.status !== "RUNNING") return execution;
    await sleep(400);
  }
  return null;
}

/**
 * Send one chat message through the workflow's Chat trigger and wait for the reply.
 * The reply is the output of the last node that ran.
 */
export async function runChat(opts: {
  workflowId: string;
  sessionId: string;
  text: string;
  mode: "test" | "webhook";
}): Promise<ChatResult> {
  const text = opts.text.trim();
  if (!text) return { ok: false, error: "Type a message first." };
  if (text.length > MAX_MESSAGE_LENGTH)
    return {
      ok: false,
      error: `Messages are limited to ${MAX_MESSAGE_LENGTH} characters.`,
    };

  let executionId: string;
  try {
    ({ executionId } = await startWorkflowRun({
      workflowId: opts.workflowId,
      triggerType: NodeType.CHAT_TRIGGER,
      mode: opts.mode,
      initialData: { chat: { text, sessionId: opts.sessionId } },
    }));
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "The workflow could not be started.",
    };
  }

  const execution = await waitForExecution(executionId, CHAT_TIMEOUT_MS);
  if (!execution)
    return {
      ok: false,
      executionId,
      error: "The workflow is taking too long to respond.",
    };
  if (execution.status === "FAILED")
    return {
      ok: false,
      executionId,
      error: execution.error ?? "The workflow failed.",
    };

  // The trigger itself "outputs" the incoming payload; the reply is the last non-trigger step.
  const last = execution.steps.find(
    (step) => !step.nodeType.endsWith("_TRIGGER"),
  );
  const reply = pickReply(last?.output);
  return {
    ok: true,
    executionId,
    reply: reply || "The workflow finished without producing a reply.",
  };
}
