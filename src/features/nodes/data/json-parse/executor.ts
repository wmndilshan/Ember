import { createExecutor, fail, requireFields } from "../../_shared/executor";

export const executor = createExecutor<{ source?: string }>({
  name: "json-parse",
  defaultVariable: "parsed",
  run: async ({ data, render }) => {
    requireFields("Parse JSON", data, { source: "JSON string" });
    try {
      return { output: JSON.parse(render(data.source)) };
    } catch {
      return fail("Parse JSON: input is not valid JSON");
    }
  },
});
