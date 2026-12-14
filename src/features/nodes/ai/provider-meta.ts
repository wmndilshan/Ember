import { CredentialType, NodeType } from "@/generated/prisma";

/** Client-safe description of every AI provider. Model creation lives in providers.ts (server only). */
export type ProviderId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "deepseek"
  | "groq"
  | "mistral"
  | "xai"
  | "openrouter"
  | "ollama";

export type ProviderMeta = {
  id: ProviderId;
  label: string;
  logo: string;
  credentialType: CredentialType;
  /** Action node that generates text with this provider. */
  actionNode: NodeType;
  /** Chat model sub-node for the AI Agent. */
  modelNode: NodeType;
  variable: string;
  defaultModel: string;
  models: string[];
  /** Embedding models, when the provider offers them. */
  embeddings?: { defaultModel: string; models: string[] };
};

export const PROVIDERS: ProviderMeta[] = [
  {
    id: "openai",
    label: "OpenAI",
    logo: "/logos/openai.svg",
    credentialType: CredentialType.OPENAI,
    actionNode: NodeType.OPENAI,
    modelNode: NodeType.LM_OPENAI,
    variable: "openai",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1"],
    embeddings: {
      defaultModel: "text-embedding-3-small",
      models: ["text-embedding-3-small", "text-embedding-3-large"],
    },
  },
  {
    id: "anthropic",
    label: "Anthropic",
    logo: "/logos/anthropic.svg",
    credentialType: CredentialType.ANTHROPIC,
    actionNode: NodeType.ANTHROPIC,
    modelNode: NodeType.LM_ANTHROPIC,
    variable: "anthropic",
    defaultModel: "claude-sonnet-4-5",
    models: ["claude-sonnet-4-5", "claude-haiku-4-5"],
  },
  {
    id: "gemini",
    label: "Google Gemini",
    logo: "/logos/gemini.svg",
    credentialType: CredentialType.GEMINI,
    actionNode: NodeType.GEMINI,
    modelNode: NodeType.LM_GEMINI,
    variable: "gemini",
    defaultModel: "gemini-2.0-flash",
    models: ["gemini-2.0-flash", "gemini-2.5-pro"],
    embeddings: {
      defaultModel: "gemini-embedding-001",
      models: ["gemini-embedding-001", "text-embedding-004"],
    },
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    logo: "/logos/deepseek.svg",
    credentialType: CredentialType.DEEPSEEK,
    actionNode: NodeType.DEEPSEEK,
    modelNode: NodeType.LM_DEEPSEEK,
    variable: "deepseek",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
  },
  {
    id: "groq",
    label: "Groq",
    logo: "/logos/groq.svg",
    credentialType: CredentialType.GROQ,
    actionNode: NodeType.GROQ,
    modelNode: NodeType.LM_GROQ,
    variable: "groq",
    defaultModel: "llama-3.3-70b-versatile",
    models: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
  },
  {
    id: "mistral",
    label: "Mistral",
    logo: "/logos/mistral.svg",
    credentialType: CredentialType.MISTRAL,
    actionNode: NodeType.MISTRAL,
    modelNode: NodeType.LM_MISTRAL,
    variable: "mistral",
    defaultModel: "mistral-small-latest",
    models: ["mistral-small-latest", "mistral-large-latest"],
    embeddings: { defaultModel: "mistral-embed", models: ["mistral-embed"] },
  },
  {
    id: "xai",
    label: "xAI Grok",
    logo: "/logos/xai.svg",
    credentialType: CredentialType.XAI,
    actionNode: NodeType.XAI,
    modelNode: NodeType.LM_XAI,
    variable: "grok",
    defaultModel: "grok-3-mini",
    models: ["grok-3-mini", "grok-4"],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    logo: "/logos/openrouter.svg",
    credentialType: CredentialType.OPENROUTER,
    actionNode: NodeType.OPENROUTER,
    modelNode: NodeType.LM_OPENROUTER,
    variable: "openrouter",
    defaultModel: "openai/gpt-4o-mini",
    models: [
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4.5",
      "google/gemini-2.0-flash-001",
      "meta-llama/llama-3.3-70b-instruct",
    ],
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    logo: "/logos/ollama.svg",
    credentialType: CredentialType.OLLAMA,
    actionNode: NodeType.OLLAMA,
    modelNode: NodeType.LM_OLLAMA,
    variable: "ollama",
    defaultModel: "llama3.2",
    models: ["llama3.2", "qwen2.5", "mistral"],
    embeddings: {
      defaultModel: "nomic-embed-text",
      models: ["nomic-embed-text", "mxbai-embed-large"],
    },
  },
];

export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id);
export const providerByCredentialType = (type: CredentialType) =>
  PROVIDERS.find((p) => p.credentialType === type);
export const EMBEDDING_PROVIDERS = PROVIDERS.filter((p) => p.embeddings);

/** Like providerById, but throws for unknown ids. Used where the id is a compile-time constant. */
export const getProvider = (id: ProviderId): ProviderMeta => {
  const provider = providerById(id);
  if (!provider) throw new Error(`Unknown AI provider "${id}"`);
  return provider;
};
