import { MousePointerIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.MANUAL_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Manual trigger",
  description: "Runs the flow when you click “Test workflow”",
  icon: MousePointerIcon,
  fields: [testDataField('{ "name": "Ada", "email": "ada@example.com" }')],
  help: [
    "Press “Test workflow” in the editor header. The test payload below becomes the starting data.",
  ],
};
