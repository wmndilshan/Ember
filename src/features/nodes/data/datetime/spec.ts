import { CalendarClockIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

const UNITS = ["seconds", "minutes", "hours", "days", "weeks"].map((u) => ({
  label: u,
  value: u,
}));

export const spec: NodeSpec = {
  type: NodeType.DATETIME,
  group: "Data",
  kind: "action",
  label: "Date & Time",
  description: "Get the current time, shift, format or compare dates",
  icon: CalendarClockIcon,
  defaultVariable: "date",
  fields: [
    variableNameField("date"),
    {
      name: "operation",
      label: "Operation",
      type: "select",
      defaultValue: "now",
      options: [
        { label: "Current time / format a date", value: "now" },
        { label: "Add time", value: "add" },
        { label: "Subtract time", value: "subtract" },
        { label: "Difference between two dates", value: "diff" },
      ],
    },
    {
      name: "base",
      label: "Date (optional)",
      type: "text",
      placeholder: "Leave empty for now, or {{webhook.body.date}}",
    },
    {
      name: "amount",
      label: "Amount",
      type: "number",
      defaultValue: "1",
      showWhen: { field: "operation", in: ["add", "subtract"] },
    },
    {
      name: "unit",
      label: "Unit",
      type: "select",
      defaultValue: "days",
      options: UNITS,
      showWhen: { field: "operation", in: ["add", "subtract", "diff"] },
    },
    {
      name: "other",
      label: "Compare with",
      type: "text",
      placeholder: "{{date.iso}}",
      showWhen: { field: "operation", in: ["diff"] },
    },
    {
      name: "timezone",
      label: "Timezone for formatted output",
      type: "text",
      placeholder: "UTC",
      description: "IANA name, e.g. Europe/London.",
    },
    {
      name: "format",
      label: "Format",
      type: "text",
      defaultValue: "YYYY-MM-DD HH:mm:ss",
      description: "Tokens: YYYY MM DD HH mm ss.",
    },
  ],
  summary: (d) =>
    d.operation && d.operation !== "now"
      ? `${d.operation} ${d.amount ?? ""} ${d.unit ?? ""}`.trim()
      : "now",
  variables: [
    { expr: "{{date.iso}}", description: "ISO 8601 timestamp" },
    {
      expr: "{{date.formatted}}",
      description: "Formatted using the pattern above",
    },
    { expr: "{{date.date}}", description: "YYYY-MM-DD (UTC)" },
    { expr: "{{date.unix}}", description: "Unix seconds" },
    { expr: "{{date.diff}}", description: "Difference (diff operation)" },
  ],
};
