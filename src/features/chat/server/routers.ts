import { TRPCError } from "@trpc/server";
import z from "zod";
import { CredentialType, NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { MAX_MESSAGE_LENGTH, runChat } from "./run-chat";

export const chatRouter = createTRPCRouter({
  /** Send a message from the editor's chat panel. Runs the saved workflow. */
  send: protectedProcedure
    .input(
      z.object({
        workflowId: z.string(),
        sessionId: z.string().min(1).max(80),
        message: z.string().max(MAX_MESSAGE_LENGTH),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workflow = await prisma.workflow.findFirst({
        where: { id: input.workflowId, userId: ctx.auth.user.id },
        include: { nodes: { where: { type: NodeType.CHAT_TRIGGER } } },
      });
      if (!workflow)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow not found",
        });
      if (!workflow.nodes.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Add a Chat trigger to this workflow and save it first.",
        });
      }
      return runChat({
        workflowId: workflow.id,
        sessionId: input.sessionId,
        text: input.message,
        mode: "test",
      });
    }),

  /** Chat trigger settings (welcome message, suggestions) for the panel. */
  config: protectedProcedure
    .input(z.object({ workflowId: z.string() }))
    .query(async ({ ctx, input }) => {
      const node = await prisma.node.findFirst({
        where: {
          workflowId: input.workflowId,
          type: NodeType.CHAT_TRIGGER,
          workflow: { userId: ctx.auth.user.id },
        },
      });
      return node ? readConfig(node.data) : null;
    }),

  /** Get active builder provider status for current user */
  getProviderStatus: protectedProcedure.query(async ({ ctx }) => {
    // Check user's saved AI credentials
    const credentials = await prisma.credential.findMany({
      where: {
        userId: ctx.auth.user.id,
        type: {
          in: [
            CredentialType.DEEPSEEK,
            CredentialType.OPENAI,
            CredentialType.GEMINI,
            CredentialType.GROQ,
            CredentialType.ANTHROPIC,
            CredentialType.OPENROUTER,
            CredentialType.OLLAMA,
          ],
        },
      },
      select: {
        id: true,
        name: true,
        type: true,
        updatedAt: true,
      },
    });

    const hasEnvDeepSeek = Boolean(process.env.DEEPSEEK_API_KEY);
    const hasEnvOpenAI = Boolean(process.env.OPENAI_API_KEY);
    const hasEnvGemini = Boolean(
      process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY,
    );
    const hasEnvGroq = Boolean(process.env.GROQ_API_KEY);

    // Determine default active provider (DeepSeek first)
    let defaultProvider = "deepseek";
    if (
      credentials.some((c) => c.type === CredentialType.DEEPSEEK) ||
      hasEnvDeepSeek
    ) {
      defaultProvider = "deepseek";
    } else if (
      credentials.some((c) => c.type === CredentialType.GEMINI) ||
      hasEnvGemini
    ) {
      defaultProvider = "gemini";
    } else if (
      credentials.some((c) => c.type === CredentialType.GROQ) ||
      hasEnvGroq
    ) {
      defaultProvider = "groq";
    } else if (
      credentials.some((c) => c.type === CredentialType.OPENAI) ||
      hasEnvOpenAI
    ) {
      defaultProvider = "openai";
    }

    return {
      defaultProvider,
      hasKeyConfigured:
        credentials.length > 0 ||
        hasEnvDeepSeek ||
        hasEnvOpenAI ||
        hasEnvGemini ||
        hasEnvGroq,
      envConfigured: {
        deepseek: hasEnvDeepSeek,
        openai: hasEnvOpenAI,
        gemini: hasEnvGemini,
        groq: hasEnvGroq,
      },
      savedCredentials: credentials,
    };
  }),
});

export const readConfig = (data: unknown) => {
  const d = (data ?? {}) as Record<string, unknown>;
  return {
    welcomeMessage:
      typeof d.welcomeMessage === "string" ? d.welcomeMessage : "",
    suggestions: String(d.suggestions ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6),
    publicAccess: d.publicAccess === true || d.publicAccess === "true",
    accessCode: typeof d.accessCode === "string" ? d.accessCode : "",
  };
};
