import { ClockIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { buildScheduleCron } from "@/lib/cron";
import { type NodeSpec, testDataField } from "../../types";

const WEEKDAY_OPTIONS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
  (label, value) => ({ label, value: String(value) }),
);

export const spec: NodeSpec = {
  type: NodeType.SCHEDULE_TRIGGER,
  group: "Triggers",
  kind: "trigger",
  unique: true,
  label: "Schedule",
  description: "Runs the flow on a recurring schedule",
  icon: ClockIcon,
  fields: [
    {
      name: "interval",
      label: "Run every",
      type: "select",
      required: true,
      defaultValue: "minutes",
      options: [
        { label: "N minutes", value: "minutes" },
        { label: "N hours", value: "hours" },
        { label: "Day (at a time)", value: "days" },
        { label: "Week (on days, at a time)", value: "weeks" },
        { label: "Custom cron expression", value: "custom" },
      ],
    },
    {
      name: "everyN",
      label: "Every N",
      type: "number",
      defaultValue: "5",
      showWhen: { field: "interval", in: ["minutes", "hours"] },
    },
    {
      name: "minute",
      label: "At minute",
      type: "number",
      defaultValue: "0",
      description: "Minute past the hour to run at (0–59).",
      showWhen: { field: "interval", in: ["hours"] },
    },
    {
      name: "time",
      label: "At time (HH:MM, 24h)",
      type: "text",
      defaultValue: "09:00",
      placeholder: "09:00",
      showWhen: { field: "interval", in: ["days", "weeks"] },
    },
    {
      name: "weekdays",
      label: "On days",
      type: "multiselect",
      defaultValue: "1,2,3,4,5",
      options: WEEKDAY_OPTIONS,
      showWhen: { field: "interval", in: ["weeks"] },
    },
    {
      name: "cron",
      label: "Cron expression",
      type: "text",
      defaultValue: "*/5 * * * *",
      placeholder: "*/5 * * * *",
      description:
        "minute hour day-of-month month day-of-week. Example: “0 9 * * 1-5” = weekdays at 09:00.",
      showWhen: { field: "interval", in: ["custom"] },
    },
    {
      name: "timezone",
      label: "Timezone (optional)",
      type: "text",
      placeholder: "Europe/London",
      description:
        "IANA name. Defaults to your account timezone (Settings), then UTC.",
    },
    testDataField(
      '{ "schedule": { "scheduledAt": "2026-01-01T09:00:00.000Z" } }',
    ),
  ],
  summary: (data) => buildScheduleCron(data as never) ?? undefined,
  help: [
    "The workflow must be switched to Active (editor header) for the schedule to run.",
  ],
  variables: [
    {
      expr: "{{schedule.scheduledAt}}",
      description: "ISO timestamp of the scheduled run",
    },
  ],
};
