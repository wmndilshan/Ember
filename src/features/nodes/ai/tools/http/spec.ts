import { GlobeIcon } from "lucide-react";
import { CredentialType, NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../../types";

export const spec: NodeSpec = {
  type: NodeType.TOOL_HTTP,
  group: "Agent parts",
  kind: "subnode",
  subKind: "tool",
  label: "HTTP Request Tool",
  description: "Lets the agent call one API",
  icon: GlobeIcon,
  fields: [
    {
      name: "toolName",
      label: "Tool name",
      type: "text",
      defaultValue: "call_api",
      description: "Letters, numbers and underscores.",
    },
    {
      name: "description",
      label: "What does this API do?",
      type: "textarea",
      rows: 3,
      required: true,
      placeholder:
        "Looks up the current weather. Pass the city as the query parameter q.",
    },
    {
      name: "baseUrl",
      label: "Base URL",
      type: "text",
      required: true,
      placeholder: "https://api.example.com/v1",
      description: "The agent can only call paths under this address.",
    },
    {
      name: "method",
      label: "Method",
      type: "select",
      defaultValue: "GET",
      options: ["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({
        label: m,
        value: m,
      })),
    },
    {
      name: "credentialId",
      label: "Bearer token (optional)",
      type: "credential",
      credentialType: CredentialType.SECRET,
    },
    {
      name: "headers",
      label: "Fixed headers",
      type: "keyvalue",
      keyPlaceholder: "X-Api-Key",
      valuePlaceholder: "{{secrets.MY_KEY}}",
    },
  ],
  summary: (d) => (d.baseUrl ? String(d.baseUrl) : undefined),
  help: [
    "The agent chooses the path, query parameters and body. It can never leave the base URL you set here.",
  ],
};
