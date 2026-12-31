import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.SENDGRID,
  group: "Apps",
  kind: "action",
  label: "Send Email (SendGrid)",
  description: "Send an email through the SendGrid API",
  icon: "/logos/sendgrid.svg",
  defaultVariable: "sendgrid",
  fields: [
    variableNameField("sendgrid"),
    {
      name: "credentialId",
      label: "SendGrid API key",
      type: "credential",
      credentialType: CredentialType.SENDGRID,
      required: true,
    },
    {
      name: "from",
      label: "From",
      type: "text",
      required: true,
      placeholder: "Ember <me@example.com>",
      description: "Must be a verified sender in SendGrid.",
    },
    { name: "to", label: "To", type: "text", required: true },
    { name: "cc", label: "Cc (optional)", type: "text" },
    { name: "bcc", label: "Bcc (optional)", type: "text" },
    { name: "subject", label: "Subject", type: "text", required: true },
    {
      name: "format",
      label: "Format",
      type: "select",
      defaultValue: "text",
      options: [
        { label: "Plain text", value: "text" },
        { label: "HTML", value: "html" },
      ],
    },
    { name: "body", label: "Body", type: "textarea", rows: 8, required: true },
  ],
  summary: (d) => (d.to ? `to ${d.to}` : undefined),
  help: [
    {
      text: "Create an API key with Mail Send permission at",
      href: "https://app.sendgrid.com/settings/api_keys",
      linkLabel: "app.sendgrid.com/settings/api_keys",
    },
  ],
  variables: [
    {
      expr: "{{sendgrid.messageId}}",
      description: "SendGrid message id header",
    },
  ],
};
