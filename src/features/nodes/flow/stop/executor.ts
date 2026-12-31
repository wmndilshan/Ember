import { NonRetriableError } from "inngest";
import { createExecutor, fail } from "../../_shared/executor";

/** Thrown to unwind the run; the runner records it as a deliberate stop. */
export class WorkflowStoppedError extends NonRetriableError {
  constructor(message: string) {
    super(message);
    this.name = "WorkflowStoppedError";
  }
}

export const executor = createExecutor<{ message?: string; status?: string }>({
  name: "stop",
  run: async ({ data, render }) => {
    const message = render(data.message).trim();
    if (data.status === "failed") fail(message || "Workflow stopped");
    // Success stops are surfaced as a normal output; the engine has no branch
    // to follow afterwards, which ends the walk.
    return {
      output: { stopped: true, message: message || "Workflow stopped" },
    };
  },
});
