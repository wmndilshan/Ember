import { PencilLineIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.SET,
  group: "Data",
  kind: "action",
  label: "Set fields",
  description: "Create or reshape values with templates",
  icon: PencilLineIcon,
  defaultVariable: "fields",
  fields: [
    variableNameField("fields"),
    {
      name: "fields",
      label: "Fields",
      type: "keyvalue",
      required: true,
      keyPlaceholder: "fullName",
      valuePlaceholder: "{{user.first}} {{user.last}}",
    },
    {
      name: "autoType",
      label: "Convert numbers, booleans and JSON automatically",
      type: "boolean",
      defaultValue: "true",
      description:
        "“42” becomes 42, “true” becomes true, and values starting with { or [ are parsed as JSON.",
    },
  ],
  summary: (d) =>
    Array.isArray(d.fields)
      ? `${d.fields.filter((r: { key?: string }) => r?.key).length} field(s)`
      : undefined,
};
