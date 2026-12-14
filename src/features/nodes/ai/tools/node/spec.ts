import { WrenchIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../../types";

/** Node types an agent may run as a tool. */
export const TOOL_NODE_TYPES: { label: string; value: NodeType }[] = [
  { label: "HTTP Request", value: NodeType.HTTP_REQUEST },
  { label: "Slack", value: NodeType.SLACK },
  { label: "Discord", value: NodeType.DISCORD },
  { label: "Telegram", value: NodeType.TELEGRAM },
  { label: "WhatsApp", value: NodeType.WHATSAPP },
  { label: "Send Email (SMTP)", value: NodeType.EMAIL },
  { label: "GitHub", value: NodeType.GITHUB },
  { label: "Google Sheets", value: NodeType.GOOGLE_SHEETS },
  { label: "Gmail", value: NodeType.GMAIL },
  { label: "Google Drive", value: NodeType.GOOGLE_DRIVE },
  { label: "Google Calendar", value: NodeType.GOOGLE_CALENDAR },
  { label: "Date & Time", value: NodeType.DATETIME },
  { label: "Vector Store", value: NodeType.VECTOR_STORE },
];

export const spec: NodeSpec = {
  type: NodeType.TOOL_NODE,
  group: "Agent parts",
  kind: "subnode",
  subKind: "tool",
  label: "Node Tool",
  description: "Lets the agent run any app node",
  icon: WrenchIcon,
  fields: [
    {
      name: "toolName",
      label: "Tool name",
      type: "text",
      required: true,
      placeholder: "send_slack_message",
      description: "Letters, numbers and underscores.",
    },
    {
      name: "description",
      label: "What does this tool do?",
      type: "textarea",
      rows: 3,
      required: true,
      placeholder: "Posts a message to the support channel in Slack.",
    },
    {
      name: "nodeType",
      label: "Node to run",
      type: "select",
      required: true,
      options: TOOL_NODE_TYPES.map((n) => ({ label: n.label, value: n.value })),
    },
    {
      name: "inputs",
      label: "Inputs the agent provides",
      type: "keyvalue",
      keyPlaceholder: "message",
      valuePlaceholder: "The text to post",
      description:
        "Each row is one input: a name and a description for the agent.",
    },
    {
      name: "parameters",
      label: "Node settings (JSON)",
      type: "json",
      rows: 8,
      required: true,
      placeholder:
        '{\n  "sendMode": "webhook",\n  "webhookUrl": "{{secrets.SLACK_HOOK}}",\n  "content": "{{input.message}}"\n}',
      description:
        "The same settings that node has in its own dialog, as JSON. Use {{input.name}} for values the agent supplies.",
    },
  ],
  summary: (d) => (d.toolName ? String(d.toolName) : undefined),
};
