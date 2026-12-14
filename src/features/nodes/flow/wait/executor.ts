import { createExecutor, fail } from "../../_shared/executor";

const UNIT_MS = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
} as const;
const MAX_WAIT_MS = 7 * 86_400_000;

export const executor = createExecutor<{
  mode?: "duration" | "until";
  amount?: string | number;
  unit?: keyof typeof UNIT_MS;
  until?: string;
}>({
  name: "wait",
  inStep: false,
  run: async ({ data, step, nodeId, render }) => {
    let ms: number;
    if (data.mode === "until") {
      const target = new Date(render(data.until).trim());
      if (Number.isNaN(target.getTime()))
        return fail("Wait: “Until” is not a valid date/time");
      ms = target.getTime() - Date.now();
    } else {
      ms = Number(data.amount) * (UNIT_MS[data.unit ?? "seconds"] ?? 0);
    }
    if (!Number.isFinite(ms)) return fail("Wait: amount must be a number");
    if (ms > MAX_WAIT_MS) return fail("Wait: maximum wait is 7 days");
    if (ms > 0) await step.sleep(`wait:${nodeId}`, ms);
    return { output: { waitedMs: Math.max(ms, 0) } };
  },
});
