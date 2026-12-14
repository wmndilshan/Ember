import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.DISCORD,
  group: "Apps",
  kind: "action",
  label: "Discord",
  description: "Post a message through a Discord webhook",
  icon: "/logos/discord.svg",
  defaultVariable: "discord",
  fields: [
    variableNameField("discord"),
    {
      name: "webhookUrl",
      label: "Webhook URL",
      type: "text",
      required: true,
      placeholder: "https://discord.com/api/webhooks/…",
      description:
        "Create one in your server's settings under Integrations, then Webhooks.",
    },
    {
      name: "content",
      label: "Message",
      type: "textarea",
      rows: 4,
      placeholder: "Summary: {{gemini.text}}",
      description: "Up to 2000 characters. Optional if you add an embed.",
    },
    {
      name: "username",
      label: "Bot username (optional)",
      type: "text",
      placeholder: "Ember",
    },
    { name: "avatarUrl", label: "Avatar URL (optional)", type: "text" },
    { name: "embedTitle", label: "Embed title (optional)", type: "text" },
    {
      name: "embedDescription",
      label: "Embed description (optional)",
      type: "textarea",
      rows: 3,
    },
    { name: "embedUrl", label: "Embed link (optional)", type: "text" },
    {
      name: "embedColor",
      label: "Embed color (hex, optional)",
      type: "text",
      placeholder: "#5865F2",
    },
    {
      name: "tts",
      label: "Text-to-speech",
      type: "boolean",
      defaultValue: "false",
    },
  ],
  summary: (d) =>
    d.content
      ? String(d.content).slice(0, 50)
      : d.embedTitle
        ? String(d.embedTitle)
        : undefined,
  variables: [
    { expr: "{{discord.messageId}}", description: "Id of the posted message" },
  ],
};
