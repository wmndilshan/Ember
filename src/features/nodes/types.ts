import type { LucideIcon } from "lucide-react";
import type { CredentialType, NodeType } from "@/generated/prisma";

/** Client-safe node metadata. Server-only code lives in each node's executor.ts. */

export type FieldOption = { label: string; value: string };

export type FieldSpec = {
  name: string;
  label: string;
  type:
    | "text"
    | "textarea"
    | "code"
    | "json"
    | "number"
    | "boolean"
    | "select"
    | "multiselect"
    | "keyvalue"
    | "conditions"
    | "knowledge"
    | "credential";
  placeholder?: string;
  description?: string;
  required?: boolean;
  options?: FieldOption[];
  defaultValue?: string;
  rows?: number;
  /** Only used by `credential` fields: which kind of stored secret to pick. */
  credentialType?: CredentialType;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** Show this field only when another field has one of the given values. */
  showWhen?: { field: string; in: string[] };
};

/** One setup step. Use the object form to attach a documentation link. */
export type HelpStep =
  | string
  | { text: string; href: string; linkLabel?: string };

export type NodeGroup =
  | "Triggers"
  | "Flow"
  | "Data"
  | "AI"
  | "Agent parts"
  | "Apps";

export type SubInput = {
  /** Handle id, one of AI_HANDLES. */
  id: "ai_model" | "ai_memory" | "ai_tool";
  label: string;
  required?: boolean;
  /** Accepts more than one sub-node (tools). */
  multiple?: boolean;
};

export type NodeOutput = { id: string; label?: string };

export type NodeData = Record<string, unknown>;

/** Rows of a `keyvalue` field. */
export type KeyValueRow = { key: string; value: string };

/** Rows of a `conditions` field. */
export type ConditionRow = { left: string; operator: string; right: string };

export type NodeSpec = {
  type: NodeType;
  group: NodeGroup;
  label: string;
  description: string;
  icon: LucideIcon | string;
  /** `trigger` nodes have no input handle and start a workflow. */
  kind: "trigger" | "action" | "subnode";
  /** Allow only one node of this type per workflow. */
  unique?: boolean;
  fields: FieldSpec[];
  /** Sub-nodes only: which kind of agent input this connects to. */
  subKind?: "model" | "memory" | "tool";
  /** Parent nodes only: handles on the bottom edge that accept sub-nodes. */
  inputs?: SubInput[];
  /** Default key under which the node's output is stored in the workflow context. */
  defaultVariable?: string;
  /** Output handles. Defaults to a single `source-1` handle. */
  outputs?: (data: NodeData) => NodeOutput[];
  /** One-line summary rendered under the node on the canvas. */
  summary?: (data: NodeData) => string | undefined;
  /** Webhook path (relative to the app URL) this trigger listens on. */
  webhookPath?: string;
  /** Setup instructions shown in the dialog. A step may link to the provider's documentation. */
  help?: HelpStep[];
  /** Template variables this node makes available. */
  variables?: { expr: string; description: string }[];
};

export const DEFAULT_OUTPUT: NodeOutput = { id: "source-1" };
export const DEFAULT_INPUT_ID = "target-1";

export const VARIABLE_NAME_REGEX = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Standard `variableName` field shared by action nodes. */
export const variableNameField = (defaultValue: string): FieldSpec => ({
  name: "variableName",
  label: "Variable name",
  type: "text",
  placeholder: defaultValue,
  defaultValue,
  required: true,
  description:
    "Reference this node's output in later nodes as {{variableName.field}}.",
});

/** Optional sample payload for triggers, used as the starting data for "Test workflow". */
export const testDataField = (placeholder: string): FieldSpec => ({
  name: "testData",
  label: "Test payload (JSON, optional)",
  type: "json",
  rows: 5,
  placeholder,
  description:
    "Starting data when you press “Test workflow”. A real run uses the actual incoming data.",
});

export const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
})();

/** Props for extra dialog content registered in registry/extras.tsx (client only). */
export type NodeExtraProps = {
  webhookUrl?: string;
  workflowId: string;
  values: Record<string, unknown>;
};
