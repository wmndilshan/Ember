import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.GOOGLE_SHEETS,
  group: "Apps",
  kind: "action",
  label: "Google Sheets",
  description: "Append, read, update or clear spreadsheet rows",
  icon: "/logos/googlesheets.svg",
  defaultVariable: "sheet",
  fields: [
    variableNameField("sheet"),
    {
      name: "credentialId",
      label: "Service account",
      type: "credential",
      credentialType: CredentialType.GOOGLE_SERVICE_ACCOUNT,
      required: true,
      description:
        "Share the spreadsheet with the service account's client_email (Editor).",
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      required: true,
      defaultValue: "append",
      options: [
        { label: "Append row(s)", value: "append" },
        { label: "Read range", value: "read" },
        { label: "Update range", value: "update" },
        { label: "Clear range", value: "clear" },
      ],
    },
    {
      name: "spreadsheetId",
      label: "Spreadsheet ID",
      type: "text",
      required: true,
      description: "The long id in the spreadsheet URL.",
    },
    {
      name: "range",
      label: "Sheet / range",
      type: "text",
      required: true,
      defaultValue: "Sheet1",
      placeholder: "Sheet1 or Sheet1!A2:D10",
    },
    {
      name: "appendMode",
      label: "Row data",
      type: "select",
      defaultValue: "columns",
      options: [
        { label: "Map to column headers (row 1)", value: "columns" },
        { label: "Raw rows (cells separated by |)", value: "rows" },
      ],
      showWhen: { field: "operation", in: ["append"] },
    },
    {
      name: "columns",
      label: "Columns",
      type: "keyvalue",
      keyPlaceholder: "Header name",
      valuePlaceholder: "{{webhook.body.email}}",
      showWhen: { field: "appendMode", in: ["columns"] },
    },
    {
      name: "values",
      label: "Rows (one per line, cells separated by |)",
      type: "textarea",
      rows: 4,
      placeholder: "{{name}} | {{email}}",
      showWhen: { field: "appendMode", in: ["rows"] },
    },
    {
      name: "updateValues",
      label: "Values (one row per line, cells separated by |)",
      type: "textarea",
      rows: 4,
      showWhen: { field: "operation", in: ["update"] },
    },
  ],
  summary: (d) =>
    d.spreadsheetId ? `${d.operation ?? "append"} ${d.range ?? ""}` : undefined,
  variables: [
    { expr: "{{json sheet.rows}}", description: "Rows read (read operation)" },
    {
      expr: "{{json sheet.records}}",
      description: "Rows as objects keyed by header (read)",
    },
    {
      expr: "{{sheet.updatedRange}}",
      description: "Range written (append/update)",
    },
  ],
};
