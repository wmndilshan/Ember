import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.SLACK,
  group: "Apps",
  kind: "action",
  label: "Slack",
  description: "Post a message to Slack",
  icon: "/logos/slack.svg",
  defaultVariable: "slack",
  fields: [
    variableNameField("slack"),
    {
      name: "sendMode",
      label: "Send with",
      type: "select",
      defaultValue: "webhook",
      options: [
        { label: "Incoming webhook URL", value: "webhook" },
        { label: "Bot token (any channel, threads, blocks)", value: "bot" },
      ],
    },
    {
      name: "webhookUrl",
      label: "Webhook URL",
      type: "text",
      required: true,
      placeholder: "https://hooks.slack.com/services/…",
      showWhen: { field: "sendMode", in: ["webhook"] },
    },
    {
      name: "payloadKey",
      label: "Payload key",
      type: "text",
      defaultValue: "text",
      description:
        "“text” for incoming webhooks; use your variable name for Workflow Builder webhooks.",
      showWhen: { field: "sendMode", in: ["webhook"] },
    },
    {
      name: "credentialId",
      label: "Slack bot",
      type: "credential",
      credentialType: CredentialType.SLACK,
      required: true,
      showWhen: { field: "sendMode", in: ["bot"] },
    },
    {
      name: "channel",
      label: "Channel",
      type: "text",
      required: true,
      placeholder: "#general or C0123456789",
      description: "Invite the bot to the channel first.",
      showWhen: { field: "sendMode", in: ["bot"] },
    },
    {
      name: "content",
      label: "Message",
      type: "textarea",
      rows: 4,
      required: true,
      placeholder: "New signup: {{webhook.body.email}}",
    },
    {
      name: "threadTs",
      label: "Reply in thread (message ts, optional)",
      type: "text",
      showWhen: { field: "sendMode", in: ["bot"] },
    },
    {
      name: "blocks",
      label: "Block Kit JSON (optional)",
      type: "json",
      rows: 5,
      showWhen: { field: "sendMode", in: ["bot"] },
    },
  ],
  summary: (d) => (d.content ? String(d.content).slice(0, 50) : undefined),
  variables: [
    {
      expr: "{{slack.ts}}",
      description: "Message timestamp (bot mode) — use as thread id",
    },
    { expr: "{{slack.channel}}", description: "Channel id (bot mode)" },
  ],
};
