import { TRPCError } from "@trpc/server";
import z from "zod";
import { providerById } from "@/features/nodes/ai/provider-meta";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { createDocument, processDocument } from "./ingest";
import { htmlToText } from "./parse";
import { searchKnowledge } from "./search";
import { fetchPublicPage } from "./url";

const owned = (userId: string, id: string) =>
  prisma.knowledgeBase.findFirstOrThrow({ where: { id, userId } });

export const knowledgeRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) =>
    prisma.knowledgeBase.findMany({
      where: { userId: ctx.auth.user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        embeddingProvider: true,
        embeddingModel: true,
        updatedAt: true,
        _count: { select: { documents: true, chunks: true } },
      },
    }),
  ),

  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const kb = await prisma.knowledgeBase.findFirstOrThrow({
        where: { id: input.id, userId: ctx.auth.user.id },
        include: {
          documents: { orderBy: { createdAt: "desc" } },
          _count: { select: { chunks: true } },
        },
      });
      return kb;
    }),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Name is required").max(80),
        description: z.string().trim().max(300).optional(),
        provider: z.string(),
        model: z.string().trim().min(1, "Embedding model is required"),
        credentialId: z.string().min(1, "Select an API key"),
        chunkSize: z.number().int().min(200).max(4000).default(1000),
        chunkOverlap: z.number().int().min(0).max(1000).default(150),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const provider = providerById(input.provider);
      if (!provider?.embeddings)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That provider does not offer embedding models",
        });
      const credential = await prisma.credential.findFirst({
        where: {
          id: input.credentialId,
          userId: ctx.auth.user.id,
          type: provider.credentialType,
        },
      });
      if (!credential)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Select a ${provider.label} secret`,
        });
      if (input.chunkOverlap >= input.chunkSize)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Overlap must be smaller than the chunk size",
        });

      return prisma.knowledgeBase.create({
        data: {
          userId: ctx.auth.user.id,
          name: input.name,
          description: input.description || null,
          embeddingProvider: provider.id,
          embeddingModel: input.model,
          embeddingCredentialId: credential.id,
          chunkSize: input.chunkSize,
          chunkOverlap: input.chunkOverlap,
        },
      });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await owned(ctx.auth.user.id, input.id);
      return prisma.knowledgeBase.update({
        where: { id: input.id },
        data: { name: input.name, description: input.description || null },
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await owned(ctx.auth.user.id, input.id);
      await prisma.knowledgeBase.delete({ where: { id: input.id } });
      return { id: input.id };
    }),

  removeDocument: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { count } = await prisma.knowledgeDocument.deleteMany({
        where: { id: input.id, knowledgeBase: { userId: ctx.auth.user.id } },
      });
      if (!count)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Document not found",
        });
      return { id: input.id };
    }),

  addText: protectedProcedure
    .input(
      z.object({
        knowledgeBaseId: z.string(),
        name: z.string().trim().min(1).max(120),
        text: z.string().min(1).max(2_000_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await owned(ctx.auth.user.id, input.knowledgeBaseId);
      const doc = await createDocument({
        userId: ctx.auth.user.id,
        knowledgeBaseId: input.knowledgeBaseId,
        name: input.name,
        sourceType: "text",
        bytes: input.text.length,
      });
      void processDocument(doc.id, {
        userId: ctx.auth.user.id,
        knowledgeBaseId: input.knowledgeBaseId,
        text: input.text,
      });
      return doc;
    }),

  addUrl: protectedProcedure
    .input(
      z.object({ knowledgeBaseId: z.string(), url: z.string().trim().min(1) }),
    )
    .mutation(async ({ ctx, input }) => {
      await owned(ctx.auth.user.id, input.knowledgeBaseId);
      let page: Awaited<ReturnType<typeof fetchPublicPage>>;
      try {
        page = await fetchPublicPage(input.url);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            error instanceof Error
              ? error.message
              : "The page could not be fetched",
        });
      }
      const text = page.html ? htmlToText(page.text) : page.text;
      if (!text.trim())
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No readable text was found on that page",
        });
      const doc = await createDocument({
        userId: ctx.auth.user.id,
        knowledgeBaseId: input.knowledgeBaseId,
        name: page.title,
        sourceType: "url",
        bytes: text.length,
      });
      void processDocument(doc.id, {
        userId: ctx.auth.user.id,
        knowledgeBaseId: input.knowledgeBaseId,
        text,
      });
      return doc;
    }),

  search: protectedProcedure
    .input(
      z.object({
        knowledgeBaseId: z.string(),
        query: z.string().trim().min(1),
        topK: z.number().int().min(1).max(20).default(5),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await searchKnowledge({ userId: ctx.auth.user.id, ...input });
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error instanceof Error ? error.message : "Search failed",
        });
      }
    }),
});
