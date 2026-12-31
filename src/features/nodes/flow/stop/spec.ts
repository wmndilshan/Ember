import { OctagonXIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.STOP,
  group: "Flow",
  kind: "action",
  label: "Stop",
  description: "End the workflow with a message",
  icon: OctagonXIcon,
  fields: [
    {
      name: "message",
      label: "Message",
      type: "textarea",
      rows: 3,
      placeholder: "Stopped because {{webhook.body.status}} is invalid",
      description:
        "Stored on the execution and shown in the run history. Leave empty for a generic message.",
    },
    {
      name: "status",
      label: "Treat as",
      type: "select",
      defaultValue: "success",
      options: [
        { label: "Completed (success)", value: "success" },
        { label: "Failed", value: "failed" },
      ],
    },
  ],
  summary: (d) =>
    d.status === "failed" ? "stop as failed" : "stop as completed",
};
