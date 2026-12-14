import { createId } from "@paralleldrive/cuid2";
import { TRPCError } from "@trpc/server";
import type { Edge, Node } from "@xyflow/react";
import { generateSlug } from "random-word-slugs";
import z from "zod";
import { PAGINATION } from "@/config/constants";
import { TRIGGER_TYPES } from "@/engine/graph";
import { startWorkflowRun } from "@/engine/start";
import { normalizeEdgeHandles } from "@/features/nodes/_shared/ai-graph";
import { specByType } from "@/features/nodes/registry/specs";
import { NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

export const workflowsRouter = createTRPCRouter({
  execute: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const workflow = await prisma.workflow.findUniqueOrThrow({
        where: { id: input.id, userId: ctx.auth.user.id },
        include: { nodes: true },
      });

      // Prefer the Manual trigger; otherwise test from the first other trigger using its sample payload.
      const triggers = workflow.nodes.filter((node) =>
        TRIGGER_TYPES.has(node.type),
      );
      const trigger =
        triggers.find((node) => node.type === NodeType.MANUAL_TRIGGER) ??
        triggers[0];
      if (!trigger) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Add a trigger node before running the workflow",
        });
      }

      let initialData: Record<string, unknown> | undefined;
      const testData = (trigger.data as { testData?: string } | null)?.testData;
      if (testData?.trim()) {
        try {
          initialData = JSON.parse(testData);
        } catch {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "The trigger's test payload is not valid JSON",
          });
        }
      }

      try {
        const { executionId } = await startWorkflowRun({
          workflowId: input.id,
          triggerType: trigger.type,
          mode: "test",
          initialData,
        });
        return { id: workflow.id, name: workflow.name, executionId };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to start the workflow",
        });
      }
    }),
  create: protectedProcedure.mutation(({ ctx }) => {
    return prisma.workflow.create({
      data: {
        name: generateSlug(3),
        userId: ctx.auth.user.id,
        nodes: {
          create: {
            type: NodeType.INITIAL,
            position: { x: 0, y: 0 },
            name: NodeType.INITIAL,
          },
        },
      },
    });
  }),
  duplicate: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const source = await prisma.workflow.findUniqueOrThrow({
        where: { id: input.id, userId: ctx.auth.user.id },
        include: { nodes: true, connections: true },
      });

      const idMap = new Map<string, string>();
      for (const node of source.nodes) {
        idMap.set(node.id, createId());
      }

      return prisma.workflow.create({
        data: {
          name: `Copy of ${source.name}`,
          userId: ctx.auth.user.id,
          active: false,
          nodes: {
            create: source.nodes.map((node) => ({
              id: idMap.get(node.id)!,
              name: node.name,
              type: node.type,
              position: node.position as object,
              data: (node.data as object) ?? {},
              credentialId: node.credentialId,
            })),
          },
          connections: {
            create: source.connections
              .map((connection) => {
                const fromNodeId = idMap.get(connection.fromNodeId);
                const toNodeId = idMap.get(connection.toNodeId);
                if (!fromNodeId || !toNodeId) return null;
                return {
                  fromNodeId,
                  toNodeId,
                  fromOutput: connection.fromOutput,
                  toInput: connection.toInput,
                };
              })
              .filter((c): c is NonNullable<typeof c> => c !== null),
          },
        },
      });
    }),
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ ctx, input }) => {
      return prisma.workflow.delete({
        where: {
          id: input.id,
          userId: ctx.auth.user.id,
        },
      });
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        quiet: z.boolean().optional(),
        nodes: z.array(
          z.object({
            id: z.string(),
            type: z.string().nullish(),
            position: z.object({ x: z.number(), y: z.number() }),
            data: z.record(z.string(), z.any()).optional(),
          }),
        ),
        edges: z.array(
          z.object({
            source: z.string(),
            target: z.string(),
            sourceHandle: z.string().nullish(),
            targetHandle: z.string().nullish(),
          }),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, nodes, edges } = input;

      const workflow = await prisma.workflow.findUniqueOrThrow({
        where: { id, userId: ctx.auth.user.id },
      });

      // Transaction to ensure consistency
      return await prisma.$transaction(async (tx) => {
        // Delete existing nodes and connections (cascade deletes connections)
        await tx.node.deleteMany({
          where: { workflowId: id },
        });

        // Create nodes
        await tx.node.createMany({
          data: nodes.map((node) => ({
            id: node.id,
            workflowId: id,
            name:
              specByType.get(node.type as NodeType)?.label ??
              node.type ??
              "unknown",
            type: node.type as NodeType,
            position: node.position,
            data: node.data || {},
          })),
        });

        const typeById = new Map(nodes.map((node) => [node.id, node.type]));

        // Create connections (normalize agent sub-node handles)
        await tx.connection.createMany({
          data: edges.map((edge) => {
            const handles = normalizeEdgeHandles(
              typeById.get(edge.source),
              edge.sourceHandle,
              edge.targetHandle,
            );
            return {
              workflowId: id,
              fromNodeId: edge.source,
              toNodeId: edge.target,
              fromOutput: handles.sourceHandle,
              toInput: handles.targetHandle,
            };
          }),
        });

        // Update workflow's updateAt timestamp
        await tx.workflow.update({
          where: { id },
          data: { updatedAt: new Date() },
        });

        return workflow;
      });
    }),
  setActive: protectedProcedure
    .input(z.object({ id: z.string(), active: z.boolean() }))
    .mutation(({ ctx, input }) => {
      return prisma.workflow.update({
        where: { id: input.id, userId: ctx.auth.user.id },
        data: { active: input.active },
      });
    }),
  updateName: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1) }))
    .mutation(({ ctx, input }) => {
      return prisma.workflow.update({
        where: { id: input.id, userId: ctx.auth.user.id },
        data: { name: input.name },
      });
    }),
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const workflow = await prisma.workflow.findUniqueOrThrow({
        where: { id: input.id, userId: ctx.auth.user.id },
        include: { nodes: true, connections: true },
      });

      // Transform server nodes to react-flow compatible nodes
      const nodes: Node[] = workflow.nodes.map((node) => ({
        id: node.id,
        type: node.type,
        position: node.position as { x: number; y: number },
        data: (node.data as Record<string, unknown>) || {},
      }));

      const typeById = new Map(workflow.nodes.map((node) => [node.id, node.type]));

      // Transform server connections to react-flow compatible edges
      const edges: Edge[] = workflow.connections.map((connection) => {
        const handles = normalizeEdgeHandles(
          typeById.get(connection.fromNodeId),
          connection.fromOutput,
          connection.toInput,
        );
        return {
          id: connection.id,
          source: connection.fromNodeId,
          target: connection.toNodeId,
          sourceHandle: handles.sourceHandle,
          targetHandle: handles.targetHandle,
        };
      });

      return {
        id: workflow.id,
        name: workflow.name,
        active: workflow.active,
        nodes,
        edges,
      };
    }),
  getMany: protectedProcedure
    .input(
      z.object({
        page: z.number().default(PAGINATION.DEFAULT_PAGE),
        pageSize: z
          .number()
          .min(PAGINATION.MIN_PAGE_SIZE)
          .max(PAGINATION.MAX_PAGE_SIZE)
          .default(PAGINATION.DEFAULT_PAGE_SIZE),
        search: z.string().default(""),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { page, pageSize, search } = input;

      const [items, totalCount] = await Promise.all([
        prisma.workflow.findMany({
          skip: (page - 1) * pageSize,
          take: pageSize,
          where: {
            userId: ctx.auth.user.id,
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
          orderBy: {
            updatedAt: "desc",
          },
          include: {
            _count: { select: { nodes: true } },
            executions: {
              take: 1,
              orderBy: { startedAt: "desc" },
              select: { status: true, startedAt: true },
            },
          },
        }),
        prisma.workflow.count({
          where: {
            userId: ctx.auth.user.id,
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
        }),
      ]);

      const totalPages = Math.ceil(totalCount / pageSize);
      const hasNextPage = page < totalPages;
      const hasPreviousPage = page > 1;

      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage,
        hasPreviousPage,
      };
    }),
});
