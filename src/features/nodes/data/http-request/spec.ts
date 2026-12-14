import { GlobeIcon } from "lucide-react";
import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

const BODY_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

export const spec: NodeSpec = {
  type: NodeType.HTTP_REQUEST,
  group: "Data",
  kind: "action",
  label: "HTTP Request",
  description: "Call any REST API",
  icon: GlobeIcon,
  defaultVariable: "http",
  fields: [
    variableNameField("http"),
    {
      name: "method",
      label: "Method",
      type: "select",
      required: true,
      defaultValue: "GET",
      options: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].map(
        (m) => ({ label: m, value: m }),
      ),
    },
    {
      name: "endpoint",
      label: "URL",
      type: "text",
      required: true,
      placeholder: "https://api.example.com/users/{{webhook.body.id}}",
      description: "Supports {{variables}}.",
    },
    {
      name: "query",
      label: "Query parameters",
      type: "keyvalue",
      keyPlaceholder: "page",
      valuePlaceholder: "1",
    },
    {
      name: "headers",
      label: "Headers",
      type: "keyvalue",
      keyPlaceholder: "X-Api-Key",
      valuePlaceholder: "{{secrets.MY_KEY}}",
    },
    {
      name: "authType",
      label: "Authentication",
      type: "select",
      defaultValue: "none",
      options: [
        { label: "None", value: "none" },
        { label: "Bearer token", value: "bearer" },
        { label: "Basic auth (secret = user:password)", value: "basic" },
        { label: "Custom header (secret = header value)", value: "header" },
      ],
    },
    {
      name: "credentialId",
      label: "Secret",
      type: "credential",
      credentialType: CredentialType.SECRET,
      required: true,
      showWhen: { field: "authType", in: ["bearer", "basic", "header"] },
    },
    {
      name: "authHeader",
      label: "Header name",
      type: "text",
      defaultValue: "X-Api-Key",
      showWhen: { field: "authType", in: ["header"] },
    },
    {
      name: "bodyType",
      label: "Body",
      type: "select",
      defaultValue: "none",
      options: [
        { label: "None", value: "none" },
        { label: "JSON", value: "json" },
        { label: "Form (urlencoded)", value: "form" },
        { label: "Raw text", value: "raw" },
      ],
      showWhen: { field: "method", in: BODY_METHODS },
    },
    {
      name: "body",
      label: "JSON body",
      type: "json",
      rows: 6,
      placeholder: '{\n  "name": "{{user.name}}"\n}',
      showWhen: { field: "bodyType", in: ["json"] },
    },
    {
      name: "formFields",
      label: "Form fields",
      type: "keyvalue",
      showWhen: { field: "bodyType", in: ["form"] },
    },
    {
      name: "rawBody",
      label: "Raw body",
      type: "textarea",
      rows: 5,
      showWhen: { field: "bodyType", in: ["raw"] },
    },
    {
      name: "responseFormat",
      label: "Response format",
      type: "select",
      defaultValue: "auto",
      options: [
        { label: "Auto-detect", value: "auto" },
        { label: "JSON", value: "json" },
        { label: "Text", value: "text" },
      ],
    },
    {
      name: "timeoutSec",
      label: "Timeout (seconds)",
      type: "number",
      defaultValue: "30",
    },
    {
      name: "neverError",
      label: "Don't fail on non-2xx responses",
      type: "boolean",
      defaultValue: "false",
      description: "Then check {{http.status}} yourself, e.g. with an IF node.",
    },
    {
      name: "includeHeaders",
      label: "Include response headers in output",
      type: "boolean",
      defaultValue: "false",
    },
  ],
  summary: (d) =>
    d.endpoint ? `${d.method ?? "GET"} ${d.endpoint}` : undefined,
  variables: [
    { expr: "{{http.data}}", description: "Parsed response body" },
    { expr: "{{http.status}}", description: "HTTP status code" },
    { expr: "{{http.ok}}", description: "true for 2xx responses" },
    {
      expr: "{{http.headers}}",
      description: "Response headers (when enabled)",
    },
  ],
};
