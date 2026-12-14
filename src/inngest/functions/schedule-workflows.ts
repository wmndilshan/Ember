import { runMaintenance } from "@/engine/retention";
import { runDueSchedules } from "@/engine/scheduler";
import { inngest } from "../client";

/** Minute tick for EXECUTION_MODE=inngest. (Inline mode uses src/instrumentation.ts.) */
export const scheduleWorkflows = inngest.createFunction(
  { id: "schedule-workflows" },
  { cron: "* * * * *" },
  async ({ event, step }) => {
    const scheduledAt = new Date(event.ts ?? Date.now());
    scheduledAt.setSeconds(0, 0);
    const started = await step.run("start-due-workflows", () =>
      runDueSchedules(scheduledAt),
    );
    await step.run("maintenance", () => runMaintenance(scheduledAt));
    return { started };
  },
);
