import { BracesIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.JSON_PARSE,
  group: "Data",
  kind: "action",
  label: "Parse JSON",
  description: "Turn a JSON string into an object",
  icon: BracesIcon,
  defaultVariable: "parsed",
  fields: [
    variableNameField("parsed"),
    {
      name: "source",
      label: "JSON string",
      type: "textarea",
      required: true,
      rows: 3,
      placeholder: "{{http.data}}",
    },
  ],
  summary: (d) => (d.source ? String(d.source) : undefined),
};
