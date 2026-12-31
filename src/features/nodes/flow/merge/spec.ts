import { GitMergeIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.MERGE,
  group: "Flow",
  kind: "action",
  label: "Merge",
  description: "Combine the outputs of several branches",
  icon: GitMergeIcon,
  defaultVariable: "merge",
  fields: [
    variableNameField("merge"),
    {
      name: "mode",
      label: "Mode",
      type: "select",
      defaultValue: "append",
      options: [
        { label: "Append all inputs into a list", value: "append" },
        { label: "Merge objects or concatenate arrays", value: "combine" },
        { label: "Use the first non-empty input", value: "first" },
      ],
      description:
        "Inputs are the outputs of every node wired directly into this one.",
    },
  ],
  summary: (d) =>
    d.mode === "combine"
      ? "combine"
      : d.mode === "first"
        ? "first non-empty"
        : "append",
  variables: [
    { expr: "{{merge.items}}", description: "Combined list (append mode)" },
    { expr: "{{merge.count}}", description: "Number of merged inputs" },
  ],
};
