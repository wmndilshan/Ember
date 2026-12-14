import { ingestText } from "@/features/knowledge/server/ingest";
import {
  formatSources,
  searchKnowledge,
} from "@/features/knowledge/server/search";
import prisma from "@/lib/db";
import { createExecutor, fail, requireFields } from "../../_shared/executor";

export const executor = createExecutor<{
  knowledgeBaseId?: string;
  operation?: "search" | "add" | "delete";
  query?: string;
  topK?: string | number;
  minScore?: string | number;
  documentName?: string;
  content?: string;
  documentId?: string;
}>({
  name: "vector-store",
  defaultVariable: "vectorStore",
  run: async ({ data, userId, render }) => {
    requireFields("Vector Store", data, { knowledgeBaseId: "Knowledge base" });
    const knowledgeBaseId = data.knowledgeBaseId as string;

    switch (data.operation ?? "search") {
      case "add": {
        requireFields("Vector Store", data, {
          documentName: "Document name",
          content: "Text to add",
        });
        const doc = await ingestText({
          userId,
          knowledgeBaseId,
          name: render(data.documentName),
          sourceType: "text",
          text: render(data.content),
        });
        if (doc.status === "FAILED")
          return fail(
            `Vector Store: ${doc.error ?? "the document could not be indexed"}`,
          );
        return { output: { documentId: doc.id, chunks: doc.chunkCount } };
      }
      case "delete": {
        requireFields("Vector Store", data, { documentId: "Document id" });
        const { count } = await prisma.knowledgeDocument.deleteMany({
          where: {
            id: render(data.documentId),
            knowledgeBase: { id: knowledgeBaseId, userId },
          },
        });
        return { output: { deleted: count > 0 } };
      }
      default: {
        requireFields("Vector Store", data, { query: "Search query" });
        const hits = await searchKnowledge({
          userId,
          knowledgeBaseId,
          query: render(data.query),
          topK: Math.min(Number(data.topK) || 4, 20),
          minScore:
            data.minScore === "" || data.minScore === undefined
              ? 0
              : Number(data.minScore) || 0,
        });
        return {
          output: {
            results: hits.map((h) => ({
              source: h.documentName,
              text: h.content,
              score: Number(h.score.toFixed(3)),
            })),
            count: hits.length,
            context: formatSources(hits),
          },
        };
      }
    }
  },
});
