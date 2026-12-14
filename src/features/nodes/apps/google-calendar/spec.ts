import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.GOOGLE_CALENDAR,
  group: "Apps",
  kind: "action",
  label: "Google Calendar",
  description: "Create, list or delete calendar events",
  icon: "/logos/googlecalendar.svg",
  defaultVariable: "event",
  fields: [
    variableNameField("event"),
    {
      name: "credentialId",
      label: "Service account",
      type: "credential",
      credentialType: CredentialType.GOOGLE_SERVICE_ACCOUNT,
      required: true,
      description:
        "Share the calendar with the service account (Make changes to events).",
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      required: true,
      defaultValue: "create",
      options: [
        { label: "Create event", value: "create" },
        { label: "List events", value: "list" },
        { label: "Delete event", value: "delete" },
      ],
    },
    {
      name: "calendarId",
      label: "Calendar ID",
      type: "text",
      required: true,
      placeholder: "you@gmail.com or an id from calendar settings",
    },
    {
      name: "summary",
      label: "Title",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      rows: 3,
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "location",
      label: "Location (optional)",
      type: "text",
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "start",
      label: "Start (ISO 8601)",
      type: "text",
      required: true,
      placeholder: "{{date.iso}}",
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "end",
      label: "End (ISO 8601)",
      type: "text",
      required: true,
      placeholder: "2026-01-01T10:00:00Z",
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "timeZone",
      label: "Timezone (optional)",
      type: "text",
      placeholder: "Europe/London",
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "attendees",
      label: "Attendee emails (comma-separated, optional)",
      type: "text",
      description: "Inviting attendees requires domain-wide delegation.",
      showWhen: { field: "operation", in: ["create"] },
    },
    {
      name: "eventId",
      label: "Event id",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["delete"] },
    },
    {
      name: "timeMin",
      label: "From (ISO 8601, optional)",
      type: "text",
      placeholder: "{{date.iso}}",
      showWhen: { field: "operation", in: ["list"] },
    },
    {
      name: "timeMax",
      label: "Until (ISO 8601, optional)",
      type: "text",
      showWhen: { field: "operation", in: ["list"] },
    },
    {
      name: "maxResults",
      label: "Max results",
      type: "number",
      defaultValue: "25",
      showWhen: { field: "operation", in: ["list"] },
    },
  ],
  summary: (d) =>
    d.summary
      ? String(d.summary)
      : d.operation
        ? String(d.operation)
        : undefined,
  variables: [
    { expr: "{{event.link}}", description: "Link to the created event" },
    { expr: "{{event.id}}", description: "Event id" },
    { expr: "{{json event.events}}", description: "Events (list)" },
  ],
};
