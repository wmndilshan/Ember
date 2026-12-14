import { CodeIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.CODE,
  group: "Data",
  kind: "action",
  label: "Code",
  description: "Run a snippet of JavaScript",
  icon: CodeIcon,
  defaultVariable: "code",
  fields: [
    variableNameField("code"),
    {
      name: "code",
      label: "JavaScript",
      type: "code",
      required: true,
      rows: 10,
      defaultValue:
        "// `input` holds every previous node's output.\nreturn { total: (input.items ?? []).length };",
      description:
        "The code is a function body: return the value to store. It runs in a restricted VM with a 1s timeout — it is not a hardened sandbox, so only let people you trust edit workflows.",
    },
  ],
  summary: () => "JavaScript",
};
