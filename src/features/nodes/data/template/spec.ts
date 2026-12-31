import { BracesIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.TEMPLATE,
  group: "Data",
  kind: "action",
  label: "Template",
  description: "Render text with Handlebars expressions",
  icon: BracesIcon,
  defaultVariable: "rendered",
  fields: [
    variableNameField("rendered"),
    {
      name: "template",
      label: "Template",
      type: "code",
      rows: 8,
      required: true,
      placeholder:
        "Hello {{webhook.body.name}}, your order {{webhook.body.id}} is confirmed.",
      description:
        "Use {{variableName.field}} to pull data from earlier nodes, and {{json value}} to embed JSON.",
    },
    {
      name: "format",
      label: "Output as",
      type: "select",
      defaultValue: "text",
      options: [
        { label: "Text", value: "text" },
        { label: "JSON (parses the rendered text)", value: "json" },
      ],
    },
  ],
  summary: (d) =>
    typeof d.template === "string" && d.template.trim()
      ? d.template.trim().slice(0, 48)
      : undefined,
  variables: [{ expr: "{{rendered}}", description: "The rendered output" }],
};
