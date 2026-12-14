import "server-only";
import { tool } from "ai";
import z from "zod";
import type { BuildContext, ToolRuntime } from "../../subnodes/types";
import { evaluateExpression } from "./evaluate";

export const buildCalculator = async (
  _ctx: BuildContext,
): Promise<ToolRuntime> => ({
  name: "calculator",
  tool: tool({
    description:
      "Evaluate an arithmetic expression exactly, e.g. (12.5 * 4) / 3. Supports + - * / % ^, brackets, sqrt, round, min, max.",
    inputSchema: z.object({
      expression: z.string().describe("The arithmetic expression to evaluate"),
    }),
    execute: async ({ expression }) => {
      try {
        return { result: evaluateExpression(expression) };
      } catch (error) {
        return {
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  }),
});
