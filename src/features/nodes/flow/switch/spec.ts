import { GitForkIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import type { NodeSpec } from "../../types";

export const parseCases = (cases: unknown): string[] =>
  String(cases ?? "")
    .split("\n")
    .map((c) => c.trim())
    .filter(Boolean);

export const spec: NodeSpec = {
  type: NodeType.SWITCH,
  group: "Flow",
  kind: "action",
  label: "Switch",
  description: "Route the flow to one of several branches",
  icon: GitForkIcon,
  fields: [
    {
      name: "value",
      label: "Value",
      type: "text",
      required: true,
      placeholder: "{{webhook.body.event}}",
    },
    {
      name: "matchMode",
      label: "A case matches when the value…",
      type: "select",
      defaultValue: "equals",
      options: [
        { label: "equals the case", value: "equals" },
        { label: "contains the case", value: "contains" },
        { label: "starts with the case", value: "startsWith" },
        { label: "ends with the case", value: "endsWith" },
        { label: "matches the case as a regular expression", value: "regex" },
      ],
    },
    {
      name: "cases",
      label: "Cases (one per line)",
      type: "textarea",
      required: true,
      rows: 4,
      placeholder: "created\nupdated\ndeleted",
      description: "Each line becomes an output. The first matching case wins.",
    },
    {
      name: "fallback",
      label: "Add a “default” output for unmatched values",
      type: "boolean",
      defaultValue: "true",
    },
  ],
  outputs: (data) => [
    ...parseCases(data.cases).map((label, i) => ({ id: `case-${i}`, label })),
    ...(data.fallback === false || data.fallback === "false"
      ? []
      : [{ id: "default", label: "default" }]),
  ],
  summary: (d) => (d.value ? `${d.value}` : undefined),
};
