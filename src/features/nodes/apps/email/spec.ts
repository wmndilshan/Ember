import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.EMAIL,
  group: "Apps",
  kind: "action",
  label: "Send Email (SMTP)",
  description: "Send an email through any SMTP server",
  icon: "/logos/email.svg",
  defaultVariable: "email",
  fields: [
    variableNameField("email"),
    {
      name: "credentialId",
      label: "SMTP account",
      type: "credential",
      credentialType: CredentialType.SMTP,
      required: true,
    },
    {
      name: "from",
      label: "From (optional)",
      type: "text",
      placeholder: "Ember <me@example.com>",
      description:
        "Defaults to the SMTP account's From address, then its username.",
    },
    {
      name: "to",
      label: "To",
      type: "text",
      required: true,
      placeholder: "{{webhook.body.email}}",
      description: "Separate several addresses with commas.",
    },
    { name: "cc", label: "Cc (optional)", type: "text" },
    { name: "bcc", label: "Bcc (optional)", type: "text" },
    { name: "replyTo", label: "Reply-To (optional)", type: "text" },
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
    {
      name: "attachments",
      label: "Attachment URLs (one per line, optional)",
      type: "textarea",
      rows: 2,
      placeholder: "https://example.com/report.pdf",
    },
  ],
  summary: (d) => (d.to ? `to ${d.to}` : undefined),
  variables: [
    { expr: "{{email.messageId}}", description: "SMTP message id" },
    { expr: "{{email.accepted}}", description: "Accepted recipients" },
  ],
};
