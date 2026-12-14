import "server-only";
import { createId } from "@paralleldrive/cuid2";
import { env } from "@/config/env";
import { inngest } from "@/inngest/client";
import { EXECUTE_WORKFLOW_EVENT } from "@/inngest/utils";
import prisma from "@/lib/db";
import {
  clearExecutionAbort,
  registerExecutionAbort,
} from "./execution-abort";
import { inlineStep } from "./inline-step";
import {
  markExecutionFailed,
  type RunWorkflowResult,
  runWorkflow,
} from "./run-workflow";

export type ExecutionMode = "manual" | "test" | "webhook" | "schedule";

export type StartRunInput = {
  workflowId: string;
  triggerType?: string;
  initialData?: Record<string, unknown>;
  mode?: ExecutionMode;
};

export type StartRunResult = {
  executionId: string;
  /** Resolves when the run finishes. Only present in inline mode. */
  done?: Promise<RunWorkflowResult | undefined>;
};

/**
 * Create the Execution row, then run the workflow in-process (inline, default)
 * or hand it to Inngest. Throws if the run can't be started, so callers can
 * report a real error instead of silently doing nothing.
 */
export async function startWorkflowRun({
  workflowId,
  triggerType,
  initialData,
  mode = "manual",
}: StartRunInput): Promise<StartRunResult> {
  const eventId = createId();
  const execution = await prisma.execution.create({
    data: {
      workflowId,
      inngestEventId: eventId,
      mode,
      ...(initialData
        ? { initialData: JSON.parse(JSON.stringify(initialData)) }
        : {}),
    },
  });
  const executionId = execution.id;

  if (env.EXECUTION_MODE === "inngest") {
    try {
      await inngest.send({
        id: eventId,
        name: EXECUTE_WORKFLOW_EVENT,
        data: { workflowId, executionId, triggerType, initialData },
      });
    } catch (error) {
      await markExecutionFailed(executionId, error);
      throw new Error(
        `Could not reach Inngest (${error instanceof Error ? error.message : error}). Start it with \`npm run inngest:dev\` or set EXECUTION_MODE=inline.`,
      );
    }
    return { executionId };
  }

  registerExecutionAbort(executionId);
  const done = runWorkflow({
    executionId,
    workflowId,
    triggerType,
    initialData,
    step: inlineStep,
  })
    .catch(async (error) => {
      console.error(`Execution ${executionId} failed:`, error);
      await markExecutionFailed(executionId, error).catch(() => {});
      return undefined;
    })
    .finally(() => {
      clearExecutionAbort(executionId);
    });
  return { executionId, done };
}
