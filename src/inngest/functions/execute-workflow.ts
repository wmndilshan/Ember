import { NonRetriableError } from "inngest";
import { markExecutionFailed, runWorkflow } from "@/engine/run-workflow";
import type { StepTools } from "@/features/nodes/_shared/executor";
import { inngest } from "../client";
import { EXECUTE_WORKFLOW_EVENT } from "../utils";

/** Durable runner used when EXECUTION_MODE=inngest. The Execution row is created by startWorkflowRun. */
export const executeWorkflow = inngest.createFunction(
  {
    id: "execute-workflow",
    // Per-node retries are a node setting; re-running the whole workflow would repeat side effects.
    retries: 0,
    onFailure: async ({ event }) => {
      const executionId = event.data.event.data.executionId;
      if (executionId) await markExecutionFailed(executionId, event.data.error);
    },
  },
  { event: EXECUTE_WORKFLOW_EVENT },
  async ({ event, step }) => {
    const { workflowId, executionId, triggerType, initialData } = event.data;
    if (!workflowId || !executionId) {
      throw new NonRetriableError("Event is missing workflowId or executionId");
    }
    const result = await runWorkflow({
      executionId,
      workflowId,
      triggerType,
      initialData,
      step: step as unknown as StepTools,
    });
    return { workflowId, result: result.context };
  },
);
