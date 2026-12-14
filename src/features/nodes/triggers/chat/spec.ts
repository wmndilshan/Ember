import { MessagesSquareIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.CHAT_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Chat",
  description: "Runs the flow for every chat message",
  icon: MessagesSquareIcon,
  fields: [
    {
      name: "welcomeMessage",
      label: "Welcome message",
      type: "text",
      placeholder: "Hi! How can I help?",
      description: "Shown at the start of a new chat.",
    },
    {
      name: "suggestions",
      label: "Suggested prompts (one per line)",
      type: "textarea",
      rows: 3,
      placeholder: "What can you do?\nSummarise our refund policy",
    },
    {
      name: "publicAccess",
      label: "Allow anyone with the link to chat",
      type: "boolean",
      defaultValue: "false",
      description:
        "Every message runs your workflow and uses your API credits. Add an access code to limit who can use it.",
    },
    {
      name: "accessCode",
      label: "Access code (optional)",
      type: "text",
      description: "Visitors must enter this code before chatting.",
      showWhen: { field: "publicAccess", in: ["true"] },
    },
    testDataField('{ "chat": { "text": "Hello", "sessionId": "test" } }'),
  ],
  summary: (d) =>
    d.publicAccess === true || d.publicAccess === "true"
      ? "Public chat"
      : "Editor chat",
  help: [
    "Open the Chat panel in the editor header to talk to this workflow.",
    "Connect an AI Agent with Conversation Memory to build an assistant that remembers the conversation.",
  ],
  variables: [
    { expr: "{{chat.text}}", description: "The visitor's message" },
    {
      expr: "{{chat.sessionId}}",
      description:
        "Identifies one conversation, so memory can be kept per chat",
    },
  ],
};
