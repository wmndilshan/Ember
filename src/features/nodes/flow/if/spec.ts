import { SplitIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.IF,
  group: "Flow",
  kind: "action",
  label: "IF",
  description: "Route the flow down a true or false branch",
  icon: SplitIcon,
  fields: [
    {
      name: "conditions",
      label: "Conditions",
      type: "conditions",
      required: true,
      description:
        "Use {{variables}} on the left. Numbers are compared numerically.",
    },
    {
      name: "combinator",
      label: "Combine conditions with",
      type: "select",
      defaultValue: "and",
      options: [
        { label: "AND (all must match)", value: "and" },
        { label: "OR (any may match)", value: "or" },
      ],
    },
  ],
  outputs: () => [
    { id: "true", label: "true" },
    { id: "false", label: "false" },
  ],
  summary: (d) => {
    const rows = Array.isArray(d.conditions) ? d.conditions : [];
    const first = rows.find((r: { left?: string }) => r?.left) as
      | { left: string; operator?: string; right?: string }
      | undefined;
    if (!first) return undefined;
    return `${first.left} ${first.operator ?? "equals"} ${first.right ?? ""}${rows.length > 1 ? ` (+${rows.length - 1})` : ""}`.trim();
  },
};
