import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { ChatDeepSeek } from "@langchain/deepseek";
import { ChatOpenAI } from "@langchain/openai";
import { CredentialType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";

export type SupportedProvider =
  | "openai"
  | "gemini"
  | "deepseek"
  | "groq"
  | "openrouter"
  | "ollama";

export interface LLMConfig {
  provider?: SupportedProvider;
  model?: string;
  temperature?: number;
  apiKey?: string;
  baseURL?: string;
}

export class LLM {
  private static readonly instances = new Map<string, BaseChatModel>();

  private constructor() {}

  /**
   * Determine the best active provider based on environment variables.
   * DeepSeek is the primary preferred default.
   */
  public static detectDefaultConfig(): {
    provider: SupportedProvider;
    model: string;
    apiKey?: string;
    baseURL?: string;
  } {
    // 1. DeepSeek (Preferred default)
    if (process.env.DEEPSEEK_API_KEY) {
      return {
        provider: "deepseek",
        model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
        apiKey: process.env.DEEPSEEK_API_KEY,
      };
    }

    // 2. Google Gemini
    const geminiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    if (geminiKey) {
      return {
        provider: "gemini",
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        apiKey: geminiKey,
        baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      };
    }

    // 3. Groq
    if (process.env.GROQ_API_KEY) {
      return {
        provider: "groq",
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        apiKey: process.env.GROQ_API_KEY,
        baseURL: "https://api.groq.com/openai/v1",
      };
    }

    // 4. OpenAI
    if (process.env.OPENAI_API_KEY) {
      return {
        provider: "openai",
        model: process.env.OPENAI_MODEL || "gpt-4o",
        apiKey: process.env.OPENAI_API_KEY,
      };
    }

    // 5. OpenRouter
    if (process.env.OPENROUTER_API_KEY) {
      return {
        provider: "openrouter",
        model: process.env.OPENROUTER_MODEL || "google/gemini-2.0-flash-001",
        apiKey: process.env.OPENROUTER_API_KEY,
        baseURL: "https://openrouter.ai/api/v1",
      };
    }

    // 6. Ollama
    if (process.env.OLLAMA_BASE_URL) {
      return {
        provider: "ollama",
        model: process.env.OLLAMA_MODEL || "llama3.2",
        apiKey: "ollama",
        baseURL: `${process.env.OLLAMA_BASE_URL.replace(/\/$/, "")}/v1`,
      };
    }

    // Default fallback to DeepSeek
    return {
      provider: "deepseek",
      model: "deepseek-chat",
    };
  }

  /**
   * Resolves the active LLM configuration for a specific user, checking:
   * 1. Explicit request payload (custom apiKey, model, provider)
   * 2. User's saved credentials in the database (Prisma Credential table)
   * 3. Environment variables (.env)
   */
  public static async resolveConfigForUser(
    userId?: string,
    requestedConfig?: LLMConfig,
  ): Promise<LLMConfig> {
    // 1. Explicit API key provided by the caller
    if (requestedConfig?.apiKey) {
      return {
        provider: requestedConfig.provider || "deepseek",
        model:
          requestedConfig.model ||
          (requestedConfig.provider === "deepseek" ? "deepseek-chat" : undefined),
        apiKey: requestedConfig.apiKey,
        baseURL: requestedConfig.baseURL,
        temperature: requestedConfig.temperature,
      };
    }

    // 2. Query user's stored credentials in database
    if (userId) {
      try {
        const credentials = await prisma.credential.findMany({
          where: {
            userId,
            type: {
              in: [
                CredentialType.DEEPSEEK,
                CredentialType.GEMINI,
                CredentialType.OPENAI,
                CredentialType.GROQ,
                CredentialType.OPENROUTER,
                CredentialType.OLLAMA,
              ],
            },
          },
          select: { type: true, value: true },
        });

        const credMap = new Map<string, string>();
        for (const c of credentials) {
          try {
            const rawVal = decrypt(c.value);
            // Handle if value was stored as JSON or string
            if (rawVal.startsWith("{")) {
              const parsed = JSON.parse(rawVal);
              credMap.set(c.type, parsed.value || parsed.apiKey || rawVal);
            } else {
              credMap.set(c.type, rawVal);
            }
          } catch {
            // Ignore decryption error
          }
        }

        // If specific provider requested
        if (requestedConfig?.provider) {
          const typeKey = requestedConfig.provider.toUpperCase();
          const savedKey = credMap.get(typeKey);
          if (savedKey) {
            return {
              provider: requestedConfig.provider,
              model:
                requestedConfig.model ||
                (requestedConfig.provider === "deepseek" ? "deepseek-chat" : undefined),
              apiKey: savedKey,
              baseURL: requestedConfig.baseURL,
              temperature: requestedConfig.temperature,
            };
          }
        }

        // Default preference order: DEEPSEEK -> GEMINI -> GROQ -> OPENAI -> OPENROUTER
        if (credMap.has(CredentialType.DEEPSEEK)) {
          return {
            provider: "deepseek",
            model: requestedConfig?.model || "deepseek-chat",
            apiKey: credMap.get(CredentialType.DEEPSEEK)!,
            temperature: requestedConfig?.temperature,
          };
        }
        if (credMap.has(CredentialType.GEMINI)) {
          return {
            provider: "gemini",
            model: requestedConfig?.model || "gemini-2.5-flash",
            apiKey: credMap.get(CredentialType.GEMINI)!,
            baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
            temperature: requestedConfig?.temperature,
          };
        }
        if (credMap.has(CredentialType.GROQ)) {
          return {
            provider: "groq",
            model: requestedConfig?.model || "llama-3.3-70b-versatile",
            apiKey: credMap.get(CredentialType.GROQ)!,
            baseURL: "https://api.groq.com/openai/v1",
            temperature: requestedConfig?.temperature,
          };
        }
        if (credMap.has(CredentialType.OPENAI)) {
          return {
            provider: "openai",
            model: requestedConfig?.model || "gpt-4o",
            apiKey: credMap.get(CredentialType.OPENAI)!,
            temperature: requestedConfig?.temperature,
          };
        }
        if (credMap.has(CredentialType.OPENROUTER)) {
          return {
            provider: "openrouter",
            model: requestedConfig?.model || "google/gemini-2.0-flash-001",
            apiKey: credMap.get(CredentialType.OPENROUTER)!,
            baseURL: "https://openrouter.ai/api/v1",
            temperature: requestedConfig?.temperature,
          };
        }
      } catch (err) {
        console.warn("Could not query user credentials for LLM:", err);
      }
    }

    // 3. Fallback to environment defaults
    const detected = LLM.detectDefaultConfig();
    return {
      provider: requestedConfig?.provider || detected.provider,
      model: requestedConfig?.model || detected.model,
      apiKey: requestedConfig?.apiKey || detected.apiKey,
      baseURL: requestedConfig?.baseURL || detected.baseURL,
      temperature: requestedConfig?.temperature,
    };
  }

  /**
   * Resolves and returns the initialized BaseChatModel instance for the user
   */
  public static async resolveModelForUser(
    userId?: string,
    requestedConfig?: LLMConfig,
  ): Promise<BaseChatModel> {
    const config = await LLM.resolveConfigForUser(userId, requestedConfig);
    return LLM.getInstance(config);
  }

  public static getInstance(config?: LLMConfig): BaseChatModel {
    const defaults = LLM.detectDefaultConfig();
    const provider = config?.provider || defaults.provider;
    const model = config?.model || defaults.model;
    const temperature = config?.temperature ?? 0.2;
    const apiKey = config?.apiKey || defaults.apiKey;
    const baseURL = config?.baseURL || defaults.baseURL;

    const cacheKey = `${provider}:${model}:${temperature}:${baseURL || "default"}:${apiKey ? apiKey.slice(-6) : "nokey"}`;
    const existing = LLM.instances.get(cacheKey);
    if (existing) return existing;

    let instance: BaseChatModel;

    if (provider === "deepseek") {
      const key = apiKey || process.env.DEEPSEEK_API_KEY;
      if (!key) {
        throw new Error(
          "DEEPSEEK_API_KEY is not defined. Please configure your DeepSeek API key in Provider Settings (⚙ in chat header) or set DEEPSEEK_API_KEY in your .env file.",
        );
      }
      instance = new ChatDeepSeek({
        model: model || "deepseek-chat",
        temperature,
        apiKey: key,
      });
    } else if (provider === "gemini") {
      const key = apiKey || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
      if (!key) {
        throw new Error(
          "GOOGLE_API_KEY or GEMINI_API_KEY is not defined. Please configure your Gemini API key in Provider Settings (⚙ in chat header) or set GEMINI_API_KEY in .env.",
        );
      }
      // Google Gemini via OpenAI-compatible API endpoint
      instance = new ChatOpenAI({
        model: model || "gemini-2.5-flash",
        temperature,
        apiKey: key,
        configuration: {
          baseURL: baseURL || "https://generativelanguage.googleapis.com/v1beta/openai/",
        },
      });
    } else if (provider === "groq") {
      const key = apiKey || process.env.GROQ_API_KEY;
      if (!key) {
        throw new Error(
          "GROQ_API_KEY is not defined. Please configure your Groq API key in Provider Settings (⚙ in chat header) or set GROQ_API_KEY in .env.",
        );
      }
      instance = new ChatOpenAI({
        model: model || "llama-3.3-70b-versatile",
        temperature,
        apiKey: key,
        configuration: {
          baseURL: baseURL || "https://api.groq.com/openai/v1",
        },
      });
    } else if (provider === "openrouter") {
      const key = apiKey || process.env.OPENROUTER_API_KEY;
      if (!key) {
        throw new Error(
          "OPENROUTER_API_KEY is not defined. Please configure your OpenRouter API key in Provider Settings (⚙ in chat header) or set OPENROUTER_API_KEY in .env.",
        );
      }
      instance = new ChatOpenAI({
        model: model || "google/gemini-2.0-flash-001",
        temperature,
        apiKey: key,
        configuration: {
          baseURL: baseURL || "https://openrouter.ai/api/v1",
        },
      });
    } else if (provider === "ollama") {
      instance = new ChatOpenAI({
        model: model || "llama3.2",
        temperature,
        apiKey: apiKey || "ollama",
        configuration: {
          baseURL: baseURL || "http://localhost:11434/v1",
        },
      });
    } else {
      // Default: OpenAI
      const key = apiKey || process.env.OPENAI_API_KEY;
      if (!key) {
        throw new Error(
          "OPENAI_API_KEY is not defined. Please configure your OpenAI or DeepSeek API key in Provider Settings (⚙ in chat header) or set DEEPSEEK_API_KEY in .env.",
        );
      }
      instance = new ChatOpenAI({
        model: model || "gpt-4o",
        temperature,
        apiKey: key,
        configuration: baseURL ? { baseURL } : undefined,
      });
    }

    LLM.instances.set(cacheKey, instance);
    return instance;
  }
}

