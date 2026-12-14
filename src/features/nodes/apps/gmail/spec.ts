import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.GMAIL,
  group: "Apps",
  kind: "action",
  label: "Gmail",
  description: "Send email from a Google Workspace mailbox",
  icon: "/logos/gmail.svg",
  defaultVariable: "gmail",
  fields: [
    variableNameField("gmail"),
    {
      name: "credentialId",
      label: "Service account",
      type: "credential",
      credentialType: CredentialType.GOOGLE_SERVICE_ACCOUNT,
      required: true,
    },
    {
      name: "sendAs",
      label: "Send as (Workspace user)",
      type: "text",
      required: true,
      placeholder: "me@yourcompany.com",
      description:
        "Requires domain-wide delegation granting the gmail.send scope to the service account. Personal @gmail.com accounts can't be used — use the SMTP node instead.",
    },
    { name: "fromName", label: "Display name (optional)", type: "text" },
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
  variables: [{ expr: "{{gmail.id}}", description: "Gmail message id" }],
};
