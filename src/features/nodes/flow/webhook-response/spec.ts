import { CornerDownRightIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.WEBHOOK_RESPONSE,
  group: "Flow",
  kind: "action",
  label: "Respond to Webhook",
  description: "Choose the status and body a webhook request gets back",
  icon: CornerDownRightIcon,
  fields: [
    {
      name: "status",
      label: "Status code",
      type: "number",
      defaultValue: "200",
    },
    {
      name: "contentType",
      label: "Content type",
      type: "select",
      defaultValue: "json",
      options: [
        { label: "JSON", value: "json" },
        { label: "Text", value: "text" },
      ],
    },
    {
      name: "body",
      label: "Response body",
      type: "json",
      rows: 6,
      placeholder: '{ "ok": true, "user": "{{webhook.body.email}}" }',
      description:
        "Rendered with Handlebars. Leave empty to return { success: true }.",
    },
  ],
  summary: (d) => (d.status ? `HTTP ${d.status}` : undefined),
  variables: [
    {
      expr: "{{webhookResponse}}",
      description: "The response object sent back to the caller",
    },
  ],
};
