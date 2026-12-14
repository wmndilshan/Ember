import "server-only";
import { fail } from "@/features/nodes/_shared/executor";
import prisma from "@/lib/db";
import { embedQuery } from "./embed";
import { type SearchHit, searchChunks } from "./vector";

export type KnowledgeSearchOptions = {
  userId: string;
  knowledgeBaseId: string;
  query: string;
  topK?: number;
  /** Drop hits below this cosine similarity. */
  minScore?: number;
};

export async function searchKnowledge({
  userId,
  knowledgeBaseId,
  query,
  topK = 4,
  minScore = 0,
}: KnowledgeSearchOptions): Promise<SearchHit[]> {
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: knowledgeBaseId, userId },
  });
  if (!kb) return fail("The selected knowledge base was not found");
  if (!query.trim()) return [];

  const embedding = await embedQuery(
    userId,
    {
      provider: kb.embeddingProvider,
      model: kb.embeddingModel,
      credentialId: kb.embeddingCredentialId,
    },
    query,
  );
  const hits = await searchChunks(userId, knowledgeBaseId, embedding, topK);
  return hits.filter((hit) => hit.score >= minScore);
}

/** Format hits as numbered sources for an LLM prompt. */
export const formatSources = (hits: SearchHit[]) =>
  hits
    .map((hit, i) => `[${i + 1}] (${hit.documentName})\n${hit.content}`)
    .join("\n\n");
