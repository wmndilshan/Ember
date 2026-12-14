import { type NodeSpec, variableNameField } from "../types";
import type { ProviderMeta } from "./provider-meta";

/** The text-generation action node for a provider. */
export const createAiSpec = (provider: ProviderMeta): NodeSpec => ({
  type: provider.actionNode,
  group: "AI",
  kind: "action",
  label: provider.label,
  description: `Generate text with ${provider.label}`,
  icon: provider.logo,
  defaultVariable: provider.variable,
  fields: [
    variableNameField(provider.variable),
    {
      name: "credentialId",
      label: provider.id === "ollama" ? "Ollama server" : "API key",
      type: "credential",
      credentialType: provider.credentialType,
      required: true,
    },
    {
      name: "model",
      label: "Model",
      type: "text",
      required: true,
      defaultValue: provider.defaultModel,
      placeholder: provider.defaultModel,
      description: `For example: ${provider.models.join(", ")}.`,
    },
    {
      name: "systemPrompt",
      label: "System prompt",
      type: "textarea",
      rows: 3,
      placeholder: "You are a helpful assistant.",
    },
    {
      name: "userPrompt",
      label: "User prompt",
      type: "textarea",
      rows: 6,
      required: true,
      placeholder: "Summarise: {{http.data}}",
      description: "Supports {{variables}} and {{json variable}}.",
    },
    {
      name: "temperature",
      label: "Temperature (optional)",
      type: "number",
      placeholder: "0.7",
      description:
        "Lower values give focused answers, higher values give more varied ones.",
    },
    {
      name: "maxTokens",
      label: "Max output tokens (optional)",
      type: "number",
      placeholder: "1024",
    },
    {
      name: "jsonMode",
      label: "Parse the reply as JSON",
      type: "boolean",
      defaultValue: "false",
      description: `Adds {{${provider.variable}.json}}. Ask for JSON in your prompt.`,
    },
  ],
  summary: (d) =>
    d.userPrompt
      ? `${d.model ?? provider.defaultModel}: ${String(d.userPrompt).slice(0, 50)}`
      : undefined,
  variables: [
    { expr: `{{${provider.variable}.text}}`, description: "Generated text" },
    {
      expr: `{{${provider.variable}.json}}`,
      description: "Parsed JSON (when enabled)",
    },
    {
      expr: `{{${provider.variable}.usage.totalTokens}}`,
      description: "Tokens used",
    },
  ],
});
