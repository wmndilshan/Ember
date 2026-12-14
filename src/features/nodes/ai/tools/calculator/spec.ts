import { CalculatorIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../../types";

export const spec: NodeSpec = {
  type: NodeType.TOOL_CALCULATOR,
  group: "Agent parts",
  kind: "subnode",
  subKind: "tool",
  label: "Calculator Tool",
  description: "Lets the agent do exact arithmetic",
  icon: CalculatorIcon,
  fields: [],
  summary: () => "Arithmetic",
  help: [
    "Gives the agent a calculator so it does not have to estimate numbers. Supports + - * / % ^, brackets and common functions such as sqrt and round.",
  ],
};
