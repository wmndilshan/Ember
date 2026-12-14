import "server-only";
import { createId } from "@paralleldrive/cuid2";
import { Prisma } from "@/generated/prisma";
import prisma from "@/lib/db";

/** pgvector text literal, e.g. `[0.1,0.2]`. */
export const toVectorLiteral = (vector: number[]) => `[${vector.join(",")}]`;

export type ChunkInsert = {
  ordinal: number;
  content: string;
  embedding: number[];
  metadata?: Record<string, unknown>;
};

export type SearchHit = {
  id: string;
  content: string;
  documentId: string;
  documentName: string;
  metadata: Record<string, unknown>;
  /** Cosine similarity, 1 = identical direction. */
  score: number;
};

/** Insert chunks with their embeddings. Prisma cannot write `vector` columns, so this uses raw SQL. */
export async function insertChunks(
  knowledgeBaseId: string,
  documentId: string,
  chunks: ChunkInsert[],
) {
  if (!chunks.length) return;
  const rows = chunks.map(
    (c) =>
      Prisma.sql`(${createId()}, ${knowledgeBaseId}, ${documentId}, ${c.ordinal}, ${c.content}, ${JSON.stringify(c.metadata ?? {})}::jsonb, ${toVectorLiteral(c.embedding)}::vector)`,
  );
  await prisma.$executeRaw`
    INSERT INTO "KnowledgeChunk" (id, "knowledgeBaseId", "documentId", ordinal, content, metadata, embedding)
    VALUES ${Prisma.join(rows)}`;
}

/** Nearest chunks by cosine distance. Always scoped to the owning user. */
export async function searchChunks(
  userId: string,
  knowledgeBaseId: string,
  embedding: number[],
  topK: number,
): Promise<SearchHit[]> {
  const literal = toVectorLiteral(embedding);
  const rows = await prisma.$queryRaw<
    (Omit<SearchHit, "score"> & { score: number | string })[]
  >`
    SELECT c.id, c.content, c."documentId", d.name AS "documentName", c.metadata,
           1 - (c.embedding <=> ${literal}::vector) AS score
    FROM "KnowledgeChunk" c
    JOIN "KnowledgeDocument" d ON d.id = c."documentId"
    JOIN "KnowledgeBase" k ON k.id = c."knowledgeBaseId"
    WHERE c."knowledgeBaseId" = ${knowledgeBaseId}
      AND k."userId" = ${userId}
      AND c.embedding IS NOT NULL
    ORDER BY c.embedding <=> ${literal}::vector
    LIMIT ${Math.max(1, Math.min(topK, 50))}`;
  return rows.map((r) => ({ ...r, score: Number(r.score) }));
}
