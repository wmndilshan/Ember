import { evaluateConditions } from "../../_shared/condition";
import { createExecutor, fail } from "../../_shared/executor";

export const executor = createExecutor<{
  conditions?: unknown;
  combinator?: string;
}>({
  name: "if",
  run: async ({ data, render }) => {
    if (
      !Array.isArray(data.conditions) ||
      !data.conditions.some((c) => c?.left)
    )
      fail("IF: add at least one condition");
    const result = evaluateConditions(data.conditions, data.combinator, render);
    return { branches: [result ? "true" : "false"], output: { result } };
  },
});
