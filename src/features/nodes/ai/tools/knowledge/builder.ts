import "server-only";
import { tool } from "ai";
import z from "zod";
import { searchKnowledge } from "@/features/knowledge/server/search";
import prisma from "@/lib/db";
import { requireFields } from "../../../_shared/executor";
import type { BuildContext, ToolRuntime } from "../../subnodes/types";

export const buildKnowledgeTool = async (
  ctx: BuildContext,
): Promise<ToolRuntime> => {
  const data = ctx.data as {
    knowledgeBaseId?: string;
    toolName?: string;
    description?: string;
    topK?: string | number;
    minScore?: string | number;
  };
  requireFields("Knowledge Base Tool", data, {
    knowledgeBaseId: "Knowledge base",
  });
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id: data.knowledgeBaseId, userId: ctx.userId },
  });
  if (!kb)
    throw new Error(
      "Knowledge Base Tool: the selected knowledge base was not found",
    );

  const topK = Math.max(1, Math.min(Number(data.topK) || 4, 10));
  const minScore =
    data.minScore === "" || data.minScore === undefined
      ? 0
      : Number(data.minScore) || 0;

  return {
    name: data.toolName || "search_knowledge",
    tool: tool({
      description:
        data.description?.trim() ||
        `Search the "${kb.name}" knowledge base and return the most relevant passages.`,
      inputSchema: z.object({
        query: z
          .string()
          .describe(
            "What to look for, phrased as a short question or keywords",
          ),
      }),
      execute: async ({ query }) => {
        const hits = await searchKnowledge({
          userId: ctx.userId,
          knowledgeBaseId: kb.id,
          query,
          topK,
          minScore,
        });
        if (!hits.length)
          return { results: [], note: "No relevant passages were found." };
        return {
          results: hits.map((h) => ({
            source: h.documentName,
            text: h.content,
            score: Number(h.score.toFixed(3)),
          })),
        };
      },
    }),
  };
};
