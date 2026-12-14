import { FilterIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { CONDITION_OPERATORS, UNARY_OPERATORS } from "../../_shared/condition";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.FILTER,
  group: "Data",
  kind: "action",
  label: "Filter list",
  description: "Keep only list items that match a condition",
  icon: FilterIcon,
  defaultVariable: "filtered",
  fields: [
    variableNameField("filtered"),
    {
      name: "list",
      label: "List path",
      type: "text",
      required: true,
      placeholder: "http.data.items",
      description: "Path to an array in the workflow data (no braces).",
    },
    {
      name: "field",
      label: "Item field (optional)",
      type: "text",
      placeholder: "status",
      description: "Leave empty to compare the item itself.",
    },
    {
      name: "operator",
      label: "Operator",
      type: "select",
      required: true,
      defaultValue: "equals",
      options: CONDITION_OPERATORS,
    },
    {
      name: "value",
      label: "Compare to",
      type: "text",
      showWhen: {
        field: "operator",
        in: CONDITION_OPERATORS.map((o) => o.value).filter(
          (v) => !UNARY_OPERATORS.includes(v),
        ),
      },
    },
  ],
  summary: (d) =>
    d.list
      ? `${d.list} where ${d.field || "item"} ${d.operator ?? "equals"}`
      : undefined,
  variables: [
    { expr: "{{json filtered.items}}", description: "Matching items" },
    { expr: "{{filtered.count}}", description: "Number of matches" },
  ],
};
