import "server-only";
import { requireFields } from "../../_shared/executor";
import { PROVIDERS, type ProviderMeta } from "../provider-meta";
import { createChatModel } from "../providers";
import type { BuildContext, ModelRuntime } from "../subnodes/types";

export const buildModel =
  (provider: ProviderMeta) =>
  async (ctx: BuildContext): Promise<ModelRuntime> => {
    const data = ctx.data as {
      credentialId?: string;
      model?: string;
      temperature?: string | number;
      maxTokens?: string | number;
    };
    requireFields(`${provider.label} Chat Model`, data, {
      credentialId: "API key",
      model: "Model",
    });
    const secret = await ctx.secret(data.credentialId, provider.credentialType);
    const temperature =
      data.temperature === "" || data.temperature === undefined
        ? undefined
        : Number(data.temperature);
    return {
      model: createChatModel(provider.id, secret, data.model as string),
      label: `${provider.label} ${data.model}`,
      temperature:
        temperature !== undefined && Number.isFinite(temperature)
          ? temperature
          : undefined,
      maxOutputTokens: Number(data.maxTokens) || undefined,
    };
  };

export const modelBuilders = Object.fromEntries(
  PROVIDERS.map((p) => [p.modelNode, buildModel(p)]),
);
