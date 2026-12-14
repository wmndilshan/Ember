import { TRPCError } from "@trpc/server";
import z from "zod";
import { CredentialType, NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { EMPTY_GRAPH, type WorkflowGraph } from "../_shared/ai-graph";
import { noopRecorder, type Recorder } from "../_shared/executor";
import { httpRequest } from "../_shared/http";
import { getExecutor } from "../registry/executors";
import { telegramSecret } from "../triggers/server";

/** Real timers for `run`, but cap sleeps so "Test step" on a Wait node stays snappy. */
const testStep = {
  run: async <T>(_id: string, fn: () => Promise<T>) => fn(),
  sleep: (_id: string, ms: number) =>
    new Promise((resolve) => setTimeout(resolve, Math.min(ms, 1000))),
};

export const nodesRouter = createTRPCRouter({
  /** Point Telegram's webhook for a bot at this workflow (or remove it). */
  telegramWebhook: protectedProcedure
    .input(
      z.object({
        workflowId: z.string(),
        credentialId: z.string(),
        url: z.string(),
        updates: z
          .enum(["message", "callback_query", "all"])
          .default("message"),
        action: z.enum(["register", "remove"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [workflow, credential] = await Promise.all([
        prisma.workflow.findFirst({
          where: { id: input.workflowId, userId: ctx.auth.user.id },
        }),
        prisma.credential.findFirst({
          where: {
            id: input.credentialId,
            userId: ctx.auth.user.id,
            type: CredentialType.TELEGRAM,
          },
        }),
      ]);
      if (!workflow || !credential)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Workflow or bot token not found",
        });

      const token = decrypt(credential.value);
      try {
        if (input.action === "remove") {
          await httpRequest(
            `https://api.telegram.org/bot${token}/deleteWebhook`,
            { method: "POST", json: {} },
          );
          return { ok: true, message: "Webhook removed." };
        }
        if (!input.url.startsWith("https://")) {
          return {
            ok: false,
            message:
              "Telegram needs a public HTTPS URL. Set NEXT_PUBLIC_APP_URL to your domain or ngrok URL.",
          };
        }
        await httpRequest(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: "POST",
          json: {
            url: input.url,
            secret_token: telegramSecret(token, workflow.id),
            allowed_updates:
              input.updates === "all"
                ? ["message", "edited_message", "callback_query"]
                : input.updates === "message"
                  ? ["message", "edited_message"]
                  : ["callback_query"],
          },
        });
        return {
          ok: true,
          message: "Webhook registered. Send your bot a message to test it.",
        };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : String(error),
        };
      }
    }),

  /** Run a single node against sample data without recording an execution. */
  test: protectedProcedure
    .input(
      z.object({
        type: z.enum(NodeType),
        data: z.record(z.string(), z.unknown()),
        context: z.record(z.string(), z.unknown()).default({}),
        /** Lets nodes that read connected sub-nodes (AI Agent) see the saved workflow. */
        workflowId: z.string().optional(),
        nodeId: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const started = Date.now();

      let graph: WorkflowGraph = EMPTY_GRAPH;
      if (input.workflowId) {
        const workflow = await prisma.workflow.findFirst({
          where: { id: input.workflowId, userId: ctx.auth.user.id },
          include: { nodes: true, connections: true },
        });
        if (workflow) {
          graph = {
            nodes: workflow.nodes.map((n) => ({
              id: n.id,
              type: n.type,
              data: (n.data ?? {}) as Record<string, unknown>,
            })),
            connections: workflow.connections.map((c) => ({
              fromNodeId: c.fromNodeId,
              toNodeId: c.toNodeId,
              fromOutput: c.fromOutput,
              toInput: c.toInput,
            })),
          };
        }
      }
      let displayed: unknown;
      const recorder: Recorder = {
        ...noopRecorder,
        success: async (_id, output) => {
          displayed = output;
        },
      };

      try {
        const result = await getExecutor(input.type)({
          data: input.data,
          nodeId: input.nodeId ?? "test",
          userId: ctx.auth.user.id,
          workflowId: input.workflowId,
          graph,
          context: input.context,
          step: testStep,
          recorder,
        });
        return {
          ok: true as const,
          output: JSON.parse(
            JSON.stringify(displayed ?? result.output ?? null),
          ) as unknown,
          branches: result.branches ?? null,
          durationMs: Date.now() - started,
        };
      } catch (error) {
        return {
          ok: false as const,
          error: error instanceof Error ? error.message : String(error),
          durationMs: Date.now() - started,
        };
      }
    }),
});
