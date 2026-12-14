import { LibraryIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../../types";

export const spec: NodeSpec = {
  type: NodeType.TOOL_KNOWLEDGE,
  group: "Agent parts",
  kind: "subnode",
  subKind: "tool",
  label: "Knowledge Base Tool",
  description: "Lets the agent search one of your knowledge bases",
  icon: LibraryIcon,
  fields: [
    {
      name: "knowledgeBaseId",
      label: "Knowledge base",
      type: "knowledge",
      required: true,
    },
    {
      name: "toolName",
      label: "Tool name",
      type: "text",
      defaultValue: "search_knowledge",
      description:
        "Letters, numbers and underscores. The agent sees this name.",
    },
    {
      name: "description",
      label: "When should the agent use it?",
      type: "textarea",
      rows: 3,
      placeholder:
        "Search the product documentation for answers about features, pricing and setup.",
      description: "A clear description helps the agent decide when to search.",
    },
    {
      name: "topK",
      label: "Passages to return",
      type: "number",
      defaultValue: "4",
    },
    {
      name: "minScore",
      label: "Minimum similarity (0 to 1, optional)",
      type: "number",
      placeholder: "0.3",
      description: "Passages below this score are ignored.",
    },
  ],
  summary: (d) => String(d.toolName ?? "search_knowledge"),
};
