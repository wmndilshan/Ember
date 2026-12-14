import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createXai } from "@ai-sdk/xai";
import type { EmbeddingModel, LanguageModel } from "ai";
import { fail } from "../_shared/executor";
import { type ProviderId, providerById } from "./provider-meta";

export type ProviderAuth = {
  /** API key, or for Ollama the stored JSON `{ baseUrl, apiKey? }`. */
  apiKey: string;
};

type OllamaSecret = { baseUrl?: string; apiKey?: string };

export const DEFAULT_OLLAMA_URL = "http://localhost:11434";

const parseOllama = (raw: string): OllamaSecret => {
  try {
    return JSON.parse(raw) as OllamaSecret;
  } catch {
    return { baseUrl: raw };
  }
};

const ollamaProvider = (raw: string) => {
  const { baseUrl, apiKey } = parseOllama(raw);
  return createOpenAICompatible({
    name: "ollama",
    baseURL: `${(baseUrl || DEFAULT_OLLAMA_URL).replace(/\/$/, "")}/v1`,
    apiKey: apiKey || undefined,
  });
};

/** Create a chat model for any supported provider. */
export const createChatModel = (
  providerId: ProviderId,
  secret: string,
  model: string,
): LanguageModel => {
  switch (providerId) {
    case "openai":
      return createOpenAI({ apiKey: secret })(model);
    case "anthropic":
      return createAnthropic({ apiKey: secret })(model);
    case "gemini":
      return createGoogleGenerativeAI({ apiKey: secret })(model);
    case "deepseek":
      return createDeepSeek({ apiKey: secret })(model);
    case "groq":
      return createGroq({ apiKey: secret })(model);
    case "mistral":
      return createMistral({ apiKey: secret })(model);
    case "xai":
      return createXai({ apiKey: secret })(model);
    case "openrouter":
      return createOpenAICompatible({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey: secret,
      }).chatModel(model);
    case "ollama":
      return ollamaProvider(secret).chatModel(model);
    default:
      return fail(`Unknown AI provider "${providerId}"`);
  }
};

/** Create an embedding model for providers that offer one. */
export const createEmbeddingModel = (
  providerId: ProviderId,
  secret: string,
  model: string,
): EmbeddingModel<string> => {
  switch (providerId) {
    case "openai":
      return createOpenAI({ apiKey: secret }).textEmbeddingModel(model);
    case "gemini":
      return createGoogleGenerativeAI({ apiKey: secret }).textEmbeddingModel(
        model,
      );
    case "mistral":
      return createMistral({ apiKey: secret }).textEmbeddingModel(model);
    case "ollama":
      return ollamaProvider(secret).textEmbeddingModel(model);
    default:
      return fail(
        `${providerById(providerId)?.label ?? providerId} does not offer embedding models`,
      );
  }
};
