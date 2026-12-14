import "server-only";
import { embed, embedMany } from "ai";
import { fail } from "@/features/nodes/_shared/executor";
import {
  type ProviderId,
  providerById,
} from "@/features/nodes/ai/provider-meta";
import { createEmbeddingModel } from "@/features/nodes/ai/providers";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";

export type EmbeddingConfig = {
  provider: string;
  model: string;
  credentialId: string | null;
};

/** Resolve the embedding model for a knowledge base using one of the user's stored secrets. */
async function resolveModel(userId: string, config: EmbeddingConfig) {
  const provider = providerById(config.provider);
  if (!provider?.embeddings)
    return fail(`${config.provider} does not offer embedding models`);
  if (!config.credentialId)
    return fail("This knowledge base has no API key selected for embeddings");

  const credential = await prisma.credential.findFirst({
    where: { id: config.credentialId, userId, type: provider.credentialType },
  });
  if (!credential)
    return fail("The API key used for this knowledge base no longer exists");

  return createEmbeddingModel(
    provider.id as ProviderId,
    decrypt(credential.value),
    config.model,
  );
}

const BATCH = 64;

/** Embed many texts, in batches. Returns one vector per input, in order. */
export async function embedTexts(
  userId: string,
  config: EmbeddingConfig,
  texts: string[],
): Promise<number[][]> {
  const model = await resolveModel(userId, config);
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const { embeddings } = await embedMany({
      model,
      values: texts.slice(i, i + BATCH),
      maxRetries: 2,
    });
    vectors.push(...embeddings);
  }
  return vectors;
}

export async function embedQuery(
  userId: string,
  config: EmbeddingConfig,
  text: string,
): Promise<number[]> {
  const model = await resolveModel(userId, config);
  const { embedding } = await embed({ model, value: text, maxRetries: 2 });
  return embedding;
}
