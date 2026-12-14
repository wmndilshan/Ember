import { HistoryIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.MEMORY_CONVERSATION,
  group: "Agent parts",
  kind: "subnode",
  subKind: "memory",
  label: "Conversation Memory",
  description: "Remembers earlier messages of a conversation",
  icon: HistoryIcon,
  fields: [
    {
      name: "sessionId",
      label: "Session ID",
      type: "text",
      required: true,
      defaultValue: "{{chat.sessionId}}",
      placeholder: "{{chat.sessionId}}",
      description:
        "Messages are remembered per session. Use a value that identifies one conversation, such as a chat session or a customer id.",
    },
    {
      name: "windowSize",
      label: "Messages to remember",
      type: "number",
      defaultValue: "10",
      description:
        "How many of the most recent messages are sent to the model each time.",
    },
  ],
  summary: (d) => `${d.windowSize ?? 10} messages`,
};
