import type { StepTools } from "@/features/nodes/_shared/executor";

/** In-process stand-in for Inngest's `step`: runs work immediately, sleeps with a timer. */
export const inlineStep: StepTools = {
  run: async (_id, fn) => fn(),
  sleep: (_id, ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
