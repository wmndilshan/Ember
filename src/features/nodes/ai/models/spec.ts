import type { NodeSpec } from "../../types";
import { PROVIDERS, type ProviderMeta } from "../provider-meta";

/** A chat model that connects into an AI Agent (or Knowledge Q&A) node. */
export const createModelSpec = (provider: ProviderMeta): NodeSpec => ({
  type: provider.modelNode,
  group: "Agent parts",
  kind: "subnode",
  subKind: "model",
  label: `${provider.label} Chat Model`,
  description: `Language model for an AI Agent’s Model input (${provider.label})`,
  icon: provider.logo,
  fields: [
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
      placeholder: "2048",
    },
  ],
  summary: (d) => String(d.model ?? provider.defaultModel),
});

export const modelSpecs = PROVIDERS.map(createModelSpec);
