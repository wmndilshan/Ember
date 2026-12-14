import { generateText } from "ai";
import { createExecutor, fail, requireFields } from "../_shared/executor";
import { asBool } from "../_shared/params";
import type { ProviderMeta } from "./provider-meta";
import { createChatModel } from "./providers";

export const createAiExecutor = (provider: ProviderMeta) =>
  createExecutor<{
    credentialId?: string;
    model?: string;
    systemPrompt?: string;
    userPrompt?: string;
    temperature?: string | number;
    maxTokens?: string | number;
    jsonMode?: boolean | string;
  }>({
    name: provider.id,
    defaultVariable: provider.variable,
    run: async ({ data, render, secret }) => {
      requireFields(provider.label, data, {
        credentialId: provider.id === "ollama" ? "Ollama server" : "API key",
        model: "Model",
        userPrompt: "User prompt",
      });
      const apiKey = await secret(data.credentialId, provider.credentialType);
      const temperature =
        data.temperature === "" || data.temperature === undefined
          ? undefined
          : Number(data.temperature);
      const maxOutputTokens = Number(data.maxTokens) || undefined;
      const { text, usage } = await generateText({
        model: createChatModel(provider.id, apiKey, data.model as string),
        system: render(data.systemPrompt) || "You are a helpful assistant.",
        prompt: render(data.userPrompt),
        ...(temperature !== undefined && Number.isFinite(temperature)
          ? { temperature }
          : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      });

      let json: unknown;
      if (asBool(data.jsonMode)) {
        // Models often wrap JSON in a markdown fence; strip it before parsing.
        const cleaned = text
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "");
        try {
          json = JSON.parse(cleaned);
        } catch {
          return fail(`${provider.label}: the reply was not valid JSON`);
        }
      }
      return {
        output: {
          text,
          ...(json !== undefined ? { json } : {}),
          usage: {
            inputTokens: usage?.inputTokens ?? 0,
            outputTokens: usage?.outputTokens ?? 0,
            totalTokens: usage?.totalTokens ?? 0,
          },
        },
      };
    },
  });
