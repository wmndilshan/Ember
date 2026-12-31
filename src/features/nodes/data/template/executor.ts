import { createExecutor, fail, requireFields } from "../../_shared/executor";

export const executor = createExecutor<{
  template?: string;
  format?: "text" | "json";
}>({
  name: "template",
  defaultVariable: "rendered",
  run: async ({ data, render }) => {
    requireFields("Template", data, { template: "Template" });
    const text = render(data.template);
    if (data.format === "json") {
      try {
        return { output: JSON.parse(text) };
      } catch {
        return fail("Template: the rendered text is not valid JSON");
      }
    }
    return { output: text };
  },
});
