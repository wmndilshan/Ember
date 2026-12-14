import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, testDataField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.WEBHOOK_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Webhook",
  description: "Runs the flow when an HTTP request hits a URL",
  icon: "/logos/webhook.svg",
  webhookPath: "/api/webhooks/generic",
  fields: [
    {
      name: "httpMethod",
      label: "HTTP method",
      type: "select",
      defaultValue: "ANY",
      options: ["ANY", "GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({
        label: m === "ANY" ? "Any method" : m,
        value: m,
      })),
    },
    {
      name: "authType",
      label: "Authentication",
      type: "select",
      defaultValue: "none",
      options: [
        { label: "None (open endpoint)", value: "none" },
        { label: "Header secret (X-Webhook-Secret)", value: "header" },
        { label: "Basic auth (secret = user:password)", value: "basic" },
      ],
    },
    {
      name: "credentialId",
      label: "Secret",
      type: "credential",
      credentialType: CredentialType.SECRET,
      required: true,
      showWhen: { field: "authType", in: ["header", "basic"] },
    },
    {
      name: "responseMode",
      label: "Respond",
      type: "select",
      defaultValue: "immediately",
      options: [
        {
          label: "Immediately (202-style acknowledgement)",
          value: "immediately",
        },
        {
          label: "When the workflow finishes (returns the last node's output)",
          value: "lastNode",
        },
      ],
      description:
        "“When finished” waits up to 25 seconds and requires EXECUTION_MODE=inline.",
    },
    {
      name: "responseCode",
      label: "Response status code",
      type: "number",
      defaultValue: "200",
    },
    testDataField(
      '{ "webhook": { "method": "POST", "body": { "event": "signup", "email": "ada@example.com" } } }',
    ),
  ],
  summary: (d) =>
    `${d.httpMethod && d.httpMethod !== "ANY" ? d.httpMethod : "Any"} · ${d.authType && d.authType !== "none" ? "authenticated" : "open"}`,
  help: [
    "Send a request to the URL above (GET, POST, PUT, PATCH or DELETE unless restricted).",
    "JSON and form bodies are parsed automatically.",
  ],
  variables: [
    {
      expr: "{{webhook.body}}",
      description: "Request body (parsed JSON / form fields, or text)",
    },
    { expr: "{{webhook.query}}", description: "Query-string parameters" },
    {
      expr: "{{webhook.headers}}",
      description: "Request headers (lowercase names)",
    },
    { expr: "{{webhook.method}}", description: "HTTP method" },
  ],
};
