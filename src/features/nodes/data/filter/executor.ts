import { evaluateCondition } from "../../_shared/condition";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { getByPath } from "../../_shared/template";

export const executor = createExecutor<{
  list?: string;
  field?: string;
  operator?: string;
  value?: string;
}>({
  name: "filter",
  defaultVariable: "filtered",
  run: async ({ data, context, render }) => {
    requireFields("Filter list", data, {
      list: "List path",
      operator: "Operator",
    });
    const list = getByPath(context, String(data.list).trim());
    if (!Array.isArray(list)) fail(`Filter list: "${data.list}" is not a list`);

    const right = render(data.value);
    const items = (list as unknown[]).filter((item) =>
      evaluateCondition(
        data.field ? getByPath(item, data.field.trim()) : item,
        data.operator ?? "equals",
        right,
      ),
    );
    return { output: { items, count: items.length } };
  },
});
