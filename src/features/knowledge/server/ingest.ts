import "server-only";
import { DocumentStatus } from "@/generated/prisma";
import prisma from "@/lib/db";
import { chunkText } from "./chunker";
import { embedTexts } from "./embed";
import { insertChunks } from "./vector";

export type IngestInput = {
  userId: string;
  knowledgeBaseId: string;
  name: string;
  sourceType: "file" | "text" | "url";
  text: string;
  bytes?: number;
};

/** Create a document row, then chunk, embed and store it. Status moves PENDING → PROCESSING → READY/FAILED. */
export async function createDocument(input: Omit<IngestInput, "text">) {
  return prisma.knowledgeDocument.create({
    data: {
      knowledgeBaseId: input.knowledgeBaseId,
      name: input.name,
      sourceType: input.sourceType,
      bytes: input.bytes ?? 0,
      status: DocumentStatus.PENDING,
    },
  });
}

export async function processDocument(
  documentId: string,
  input: Pick<IngestInput, "userId" | "knowledgeBaseId" | "text">,
) {
  await prisma.knowledgeDocument.update({
    where: { id: documentId },
    data: { status: DocumentStatus.PROCESSING, error: null },
  });
  try {
    const kb = await prisma.knowledgeBase.findFirstOrThrow({
      where: { id: input.knowledgeBaseId, userId: input.userId },
    });
    const pieces = chunkText(input.text, kb.chunkSize, kb.chunkOverlap);
    if (!pieces.length) throw new Error("The document has no text to index.");

    const vectors = await embedTexts(
      input.userId,
      {
        provider: kb.embeddingProvider,
        model: kb.embeddingModel,
        credentialId: kb.embeddingCredentialId,
      },
      pieces,
    );

    const dimensions = vectors[0]?.length ?? 0;
    if (kb.dimensions && kb.dimensions !== dimensions) {
      throw new Error(
        `The embedding model returned ${dimensions} dimensions but this knowledge base uses ${kb.dimensions}. Create a new knowledge base to switch models.`,
      );
    }
    if (!kb.dimensions)
      await prisma.knowledgeBase.update({
        where: { id: kb.id },
        data: { dimensions },
      });

    await insertChunks(
      kb.id,
      documentId,
      pieces.map((content, ordinal) => ({
        ordinal,
        content,
        embedding: vectors[ordinal],
      })),
    );
    await prisma.knowledgeDocument.update({
      where: { id: documentId },
      data: { status: DocumentStatus.READY, chunkCount: pieces.length },
    });
  } catch (error) {
    await prisma.knowledgeChunk.deleteMany({ where: { documentId } });
    await prisma.knowledgeDocument.update({
      where: { id: documentId },
      data: {
        status: DocumentStatus.FAILED,
        error: error instanceof Error ? error.message : String(error),
        chunkCount: 0,
      },
    });
  }
}

/** Convenience: create and fully process a document in one call (used by nodes and tests). */
export async function ingestText(input: IngestInput) {
  const doc = await createDocument(input);
  await processDocument(doc.id, input);
  return prisma.knowledgeDocument.findUniqueOrThrow({ where: { id: doc.id } });
}
