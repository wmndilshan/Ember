import "server-only";
import { NodeType } from "@/generated/prisma";
import { buildScheduleCron, cronMatches, type ScheduleData } from "@/lib/cron";
import prisma from "@/lib/db";
import { runMaintenance } from "./retention";
import { startWorkflowRun } from "./start";

/** Start every active workflow whose Schedule trigger is due at `now`. Returns how many started. */
export async function runDueSchedules(now: Date): Promise<number> {
  const triggers = await prisma.node.findMany({
    where: { type: NodeType.SCHEDULE_TRIGGER, workflow: { active: true } },
    select: {
      workflowId: true,
      data: true,
      workflow: { select: { user: { select: { timezone: true } } } },
    },
  });

  const due = new Set<string>();
  for (const trigger of triggers) {
    const data = (trigger.data ?? {}) as ScheduleData & { timezone?: string };
    const cron = buildScheduleCron(data);
    const timeZone = data.timezone || trigger.workflow.user.timezone || "UTC";
    if (cron && cronMatches(cron, now, timeZone)) due.add(trigger.workflowId);
  }

  await Promise.all(
    [...due].map((workflowId) =>
      startWorkflowRun({
        workflowId,
        triggerType: NodeType.SCHEDULE_TRIGGER,
        mode: "schedule",
        initialData: { schedule: { scheduledAt: now.toISOString() } },
      }).catch((error) =>
        console.error(`Schedule start failed for ${workflowId}:`, error),
      ),
    ),
  );
  return due.size;
}

const globalState = globalThis as unknown as {
  __emberScheduler?: NodeJS.Timeout;
};

/** In-process minute ticker used in inline mode. Guarded so HMR doesn't stack timers. */
export function startInlineScheduler() {
  if (globalState.__emberScheduler) return;

  const tick = () => {
    const now = new Date();
    now.setSeconds(0, 0);
    runDueSchedules(now).catch((error) =>
      console.error("Scheduler tick failed:", error),
    );
  };
  // Align to the next minute boundary, then tick every 60s.
  const delay = 60_000 - (Date.now() % 60_000);
  globalState.__emberScheduler = setTimeout(() => {
    tick();
    globalState.__emberScheduler = setInterval(tick, 60_000);
  }, delay);
}

/** Runs left RUNNING by a previous process can never finish; mark them failed. */
export async function failInterruptedExecutions() {
  await prisma.execution.updateMany({
    where: { status: "RUNNING" },
    data: {
      status: "FAILED",
      error: "Interrupted by a server restart",
      completedAt: new Date(),
    },
  });
}
