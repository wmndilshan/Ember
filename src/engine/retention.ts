import "server-only";
import prisma from "@/lib/db";

export const DEFAULT_RETENTION_DAYS = 30;

/** Days to keep finished executions. `0` keeps everything. */
export const retentionDays = () => {
  const raw = process.env.EXECUTION_RETENTION_DAYS;
  if (raw === undefined || raw === "") return DEFAULT_RETENTION_DAYS;
  const days = Number(raw);
  return Number.isFinite(days) && days >= 0 ? days : DEFAULT_RETENTION_DAYS;
};

/** Delete finished executions (and, by cascade, their steps) older than the retention window. */
export async function pruneOldExecutions(
  now = new Date(),
  days = retentionDays(),
): Promise<number> {
  if (days <= 0) return 0;
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  const { count } = await prisma.execution.deleteMany({
    where: { completedAt: { lt: cutoff } },
  });
  return count;
}

/** Housekeeping that runs once a day at 03:00 UTC from whichever scheduler is active. */
export async function runMaintenance(now: Date) {
  if (now.getUTCHours() !== 3 || now.getUTCMinutes() !== 0) return;
  const removed = await pruneOldExecutions(now);
  if (removed)
    console.info(
      `Removed ${removed} execution(s) older than ${retentionDays()} days.`,
    );
}
