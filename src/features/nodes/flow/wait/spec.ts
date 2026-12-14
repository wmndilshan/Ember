import { TimerIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.WAIT,
  group: "Flow",
  kind: "action",
  label: "Wait",
  description: "Pause the flow for a while",
  icon: TimerIcon,
  fields: [
    {
      name: "mode",
      label: "Wait",
      type: "select",
      defaultValue: "duration",
      options: [
        { label: "For a duration", value: "duration" },
        { label: "Until a date/time", value: "until" },
      ],
    },
    {
      name: "amount",
      label: "Amount",
      type: "number",
      required: true,
      defaultValue: "10",
      showWhen: { field: "mode", in: ["duration"] },
    },
    {
      name: "unit",
      label: "Unit",
      type: "select",
      defaultValue: "seconds",
      options: [
        { label: "Seconds", value: "seconds" },
        { label: "Minutes", value: "minutes" },
        { label: "Hours", value: "hours" },
        { label: "Days", value: "days" },
      ],
      showWhen: { field: "mode", in: ["duration"] },
    },
    {
      name: "until",
      label: "Until (ISO 8601)",
      type: "text",
      required: true,
      placeholder: "{{date.iso}}",
      showWhen: { field: "mode", in: ["until"] },
    },
  ],
  summary: (d) =>
    d.mode === "until"
      ? `until ${d.until ?? "…"}`
      : d.amount
        ? `${d.amount} ${d.unit ?? "seconds"}`
        : undefined,
};
