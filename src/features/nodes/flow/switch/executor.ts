import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { parseCases } from "./spec";

const matchers: Record<string, (value: string, test: string) => boolean> = {
  equals: (v, t) => v === t,
  contains: (v, t) => v.includes(t),
  startsWith: (v, t) => v.startsWith(t),
  endsWith: (v, t) => v.endsWith(t),
  regex: (v, t) => {
    try {
      return new RegExp(t).test(v);
    } catch {
      return fail(`Switch: "${t}" is not a valid regular expression`);
    }
  },
};

export const executor = createExecutor<{
  value?: string;
  cases?: string;
  matchMode?: string;
  fallback?: boolean | string;
}>({
  name: "switch",
  run: async ({ data, render }) => {
    requireFields("Switch", data, { value: "Value", cases: "Cases" });
    const value = render(data.value).trim();
    const match = matchers[data.matchMode ?? "equals"] ?? matchers.equals;
    const index = parseCases(data.cases).findIndex((c) => match(value, c));
    const branch =
      index === -1
        ? data.fallback === false || data.fallback === "false"
          ? null
          : "default"
        : `case-${index}`;
    return {
      branches: branch ? [branch] : [],
      output: { value, matched: index === -1 ? null : index },
    };
  },
});
