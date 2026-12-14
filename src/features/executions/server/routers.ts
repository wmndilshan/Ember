import { TRPCError } from "@trpc/server";
import z from "zod";
import { PAGINATION } from "@/config/constants";
import { abortExecution } from "@/engine/execution-abort";
import {
  type ExecutionMode,
  startWorkflowRun,
} from "@/engine/start";
import { ExecutionStatus } from "@/generated/prisma";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

const withSteps = {
  workflow: { select: { id: true, name: true } },
  steps: { orderBy: { startedAt: "asc" as const } },
};

/** Polling payloads: skip heavy step `output` JSON to keep editor ticks cheap. */
const withStepsSlim = {
  workflow: { select: { id: true, name: true } },
  steps: {
    orderBy: { startedAt: "asc" as const },
    select: {
      id: true,
      nodeId: true,
      nodeType: true,
      nodeName: true,
      status: true,
      error: true,
      startedAt: true,
      finishedAt: true,
    },
  },
};

/**
 * While a run is in progress, include outputs for finished steps only so the
 * node dialog Input pane can offer {{variables}} before the whole run ends.
 */
const withStepsLiveProgress = {
  workflow: { select: { id: true, name: true } },
  steps: {
    orderBy: { startedAt: "asc" as const },
    select: {
      id: true,
      nodeId: true,
      nodeType: true,
      nodeName: true,
      status: true,
      error: true,
      startedAt: true,
      finishedAt: true,
      // Prisma can't conditionally select `output` per row; strip RUNNING below.
      output: true,
    },
  },
};

const ownedExecution = (id: string, userId: string) =>
  prisma.execution.findFirst({
    where: { id, workflow: { userId } },
  });

export const executionsRouter = createTRPCRouter({
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(({ ctx, input }) => {
      return prisma.execution.findUniqueOrThrow({
        where: { id: input.id, workflow: { userId: ctx.auth.user.id } },
        include: withSteps,
      });
    }),

  /** Polled by the editor while a run is active (outputs for finished steps only). */
  live: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const execution = await prisma.execution.findFirst({
        where: { id: input.id, workflow: { userId: ctx.auth.user.id } },
        include: withStepsLiveProgress,
      });
      if (!execution) return null;
      if (execution.status === ExecutionStatus.RUNNING) {
        return {
          ...execution,
          steps: execution.steps.map((step) =>
            step.status === "SUCCESS"
              ? step
              : { ...step, output: undefined },
          ),
        };
      }
      // After finish, hydrate full steps for the node dialog / I-O panes.
      return prisma.execution.findFirst({
        where: { id: execution.id },
        include: withSteps,
      });
    }),

  /** Most recent run of a workflow: feeds the editor's Input/Output panes and node badges. */
  latestForWorkflow: protectedProcedure
    .input(z.object({ workflowId: z.string() }))
    .query(async ({ ctx, input }) => {
      const execution = await prisma.execution.findFirst({
        where: {
          workflowId: input.workflowId,
          workflow: { userId: ctx.auth.user.id },
        },
        orderBy: { startedAt: "desc" },
        include: withStepsSlim,
      });
      if (!execution || execution.status === ExecutionStatus.RUNNING) {
        return execution;
      }

      return prisma.execution.findFirst({
        where: { id: execution.id },
        include: withSteps,
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ ctx, input }) => {
      return prisma.execution.delete({
        where: { id: input.id, workflow: { userId: ctx.auth.user.id } },
        select: { id: true },
      });
    }),

  cancel: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const execution = await ownedExecution(input.id, ctx.auth.user.id);
      if (!execution) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Execution not found" });
      }
      if (execution.status !== ExecutionStatus.RUNNING) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only running executions can be cancelled",
        });
      }

      abortExecution(execution.id);

      return prisma.execution.update({
        where: { id: execution.id },
        data: {
          status: ExecutionStatus.FAILED,
          error: "Cancelled by user",
          completedAt: new Date(),
        },
        include: withSteps,
      });
    }),

  rerun: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const execution = await ownedExecution(input.id, ctx.auth.user.id);
      if (!execution) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Execution not found" });
      }

      const initialData =
        execution.initialData &&
        typeof execution.initialData === "object" &&
        !Array.isArray(execution.initialData)
          ? (execution.initialData as Record<string, unknown>)
          : undefined;

      try {
        const { executionId } = await startWorkflowRun({
          workflowId: execution.workflowId,
          mode: (execution.mode as ExecutionMode) || "manual",
          initialData,
        });
        return { id: executionId, workflowId: execution.workflowId };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "Failed to re-run the workflow",
        });
      }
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
        workflowId: z.string().optional(),
        status: z.enum(ExecutionStatus).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { page, pageSize, workflowId, status } = input;
      const where = {
        workflow: { userId: ctx.auth.user.id },
        ...(workflowId ? { workflowId } : {}),
        ...(status ? { status } : {}),
      };

      const [items, totalCount] = await Promise.all([
        prisma.execution.findMany({
          skip: (page - 1) * pageSize,
          take: pageSize,
          where,
          orderBy: { startedAt: "desc" },
          include: { workflow: { select: { id: true, name: true } } },
        }),
        prisma.execution.count({ where }),
      ]);

      const totalPages = Math.ceil(totalCount / pageSize);
      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      };
    }),
});
