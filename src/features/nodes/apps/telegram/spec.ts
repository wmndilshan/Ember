import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.TELEGRAM,
  group: "Apps",
  kind: "action",
  label: "Telegram",
  description: "Send messages, photos and files with a Telegram bot",
  icon: "/logos/telegram.svg",
  defaultVariable: "telegram",
  fields: [
    variableNameField("telegram"),
    {
      name: "credentialId",
      label: "Bot token",
      type: "credential",
      credentialType: CredentialType.TELEGRAM,
      required: true,
    },
    {
      name: "operation",
      label: "Action",
      type: "select",
      defaultValue: "sendMessage",
      options: [
        { label: "Send message", value: "sendMessage" },
        { label: "Send photo", value: "sendPhoto" },
        { label: "Send document", value: "sendDocument" },
      ],
    },
    {
      name: "chatId",
      label: "Chat ID",
      type: "text",
      required: true,
      placeholder: "{{telegram.chatId}} or @channelname",
    },
    {
      name: "text",
      label: "Message",
      type: "textarea",
      rows: 4,
      required: true,
      showWhen: { field: "operation", in: ["sendMessage"] },
    },
    {
      name: "fileUrl",
      label: "File URL",
      type: "text",
      required: true,
      placeholder: "https://example.com/image.png",
      showWhen: { field: "operation", in: ["sendPhoto", "sendDocument"] },
    },
    {
      name: "caption",
      label: "Caption (optional)",
      type: "textarea",
      rows: 2,
      showWhen: { field: "operation", in: ["sendPhoto", "sendDocument"] },
    },
    {
      name: "parseMode",
      label: "Format",
      type: "select",
      defaultValue: "none",
      options: [
        { label: "Plain text", value: "none" },
        { label: "Markdown", value: "Markdown" },
        { label: "HTML", value: "HTML" },
      ],
    },
    { name: "replyTo", label: "Reply to message id (optional)", type: "text" },
    {
      name: "silent",
      label: "Send silently",
      type: "boolean",
      defaultValue: "false",
    },
    {
      name: "disablePreview",
      label: "Disable link previews",
      type: "boolean",
      defaultValue: "false",
      showWhen: { field: "operation", in: ["sendMessage"] },
    },
  ],
  summary: (d) =>
    d.text
      ? String(d.text).slice(0, 50)
      : d.fileUrl
        ? String(d.fileUrl)
        : undefined,
  variables: [
    { expr: "{{telegram.messageId}}", description: "Id of the sent message" },
    { expr: "{{telegram.chatId}}", description: "Chat id" },
  ],
};
