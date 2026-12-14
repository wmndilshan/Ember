import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.TELEGRAM_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Telegram trigger",
  description: "Runs the flow when your Telegram bot receives a message",
  icon: "/logos/telegram.svg",
  webhookPath: "/api/webhooks/telegram",
  fields: [
    {
      name: "credentialId",
      label: "Bot token",
      type: "credential",
      credentialType: CredentialType.TELEGRAM,
      required: true,
    },
    {
      name: "updates",
      label: "Listen for",
      type: "select",
      defaultValue: "message",
      options: [
        { label: "Messages", value: "message" },
        { label: "Button presses (callback queries)", value: "callback_query" },
        { label: "Both", value: "all" },
      ],
    },
    testDataField(
      '{ "telegram": { "chatId": 123456, "text": "Hello", "from": { "username": "ada" } } }',
    ),
  ],
  summary: (d) =>
    d.credentialId ? `Bot · ${d.updates ?? "message"}` : undefined,
  help: [
    "Select your bot token, save, then press “Register webhook with Telegram”.",
    "Telegram will post updates to the URL above; requests are verified with a secret token.",
  ],
  variables: [
    {
      expr: "{{telegram.text}}",
      description: "Message text (or callback data for button presses)",
    },
    { expr: "{{telegram.chatId}}", description: "Chat to reply to" },
    { expr: "{{telegram.from.username}}", description: "Sender's username" },
    { expr: "{{telegram.messageId}}", description: "Message id" },
    { expr: "{{json telegram.raw}}", description: "The full Telegram update" },
  ],
};
