import "server-only";
import { inspect } from "node:util";
import { NonRetriableError } from "inngest";
import type {
  StepTools,
  WorkflowContext,
} from "@/features/nodes/_shared/executor";
import { isSubNodeType } from "@/features/nodes/_shared/subnode-types";
import { getExecutor } from "@/features/nodes/registry/executors";
import { ExecutionStatus, type NodeType } from "@/generated/prisma";
import prisma from "@/lib/db";
import {
  ExecutionCancelledError,
  isExecutionAborted,
} from "./execution-abort";
import { TRIGGER_TYPES, topologicalSort } from "./graph";
import { createRecorder } from "./recorder";

export type RunWorkflowInput = {
  executionId: string;
  workflowId: string;
  /** Only start from trigger nodes of this type. Omit to start from every trigger. */
  triggerType?: string;
  initialData?: WorkflowContext;
  step: StepTools;
};

export type RunWorkflowResult = {
  context: WorkflowContext;
  /** Output of the last node that ran (used for "respond with last node" webhooks). */
  lastOutput: unknown;
};

/**
 * Walks the workflow graph from the trigger node(s), following only the edges
 * each node selects, recording every step. Shared by the inline and Inngest runners.
 */
export async function runWorkflow({
  executionId,
  workflowId,
  triggerType,
  initialData,
  step,
}: RunWorkflowInput): Promise<RunWorkflowResult> {
  const { sortedNodes, connections, userId } = await step.run(
    "prepare-workflow",
    async () => {
      const workflow = await prisma.workflow.findUniqueOrThrow({
        where: { id: workflowId },
        include: { nodes: true, connections: true },
      });
      return {
        sortedNodes: topologicalSort(workflow.nodes, workflow.connections),
        connections: workflow.connections,
        userId: workflow.userId,
      };
    },
  );

  const recorder = createRecorder(executionId, sortedNodes);
  const graph = {
    nodes: sortedNodes.map((n) => ({
      id: n.id,
      type: n.type as string,
      data: (n.data ?? {}) as Record<string, unknown>,
    })),
    connections: connections.map((c) => ({
      fromNodeId: c.fromNodeId,
      toNodeId: c.toNodeId,
      fromOutput: c.fromOutput,
      toInput: c.toInput,
    })),
  };

  const active = new Set(
    sortedNodes
      .filter((node) =>
        triggerType ? node.type === triggerType : TRIGGER_TYPES.has(node.type),
      )
      .map((node) => node.id),
  );
  if (active.size === 0) {
    throw new NonRetriableError(
      `Workflow has no ${triggerType ?? "trigger"} node to start from`,
    );
  }

  let context: WorkflowContext = initialData ?? {};
  let lastOutput: unknown = null;
  const executed = new Set<string>();

  for (const node of sortedNodes) {
    if (!active.has(node.id)) continue;

    if (isExecutionAborted(executionId)) {
      throw new ExecutionCancelledError();
    }

    const result = await getExecutor(node.type as NodeType)({
      data: node.data as Record<string, unknown>,
      nodeId: node.id,
      userId,
      context,
      step,
      recorder,
      workflowId,
      graph,
    });
    context = result.context;
    lastOutput = result.output ?? lastOutput;
    executed.add(node.id);

    // Follow every outgoing edge, or only the output handles the node selected (IF, Switch).
    for (const connection of connections) {
      if (
        connection.fromNodeId === node.id &&
        (!result.branches || result.branches.includes(connection.fromOutput))
      ) {
        active.add(connection.toNodeId);
      }
    }
  }

  // Nodes the walk never reached (other branches, other triggers) are shown as skipped.
  for (const node of sortedNodes) {
    // Sub-nodes (models, memory, tools) run only when their agent asks, so they are never "skipped".
    if (
      !executed.has(node.id) &&
      node.type !== "INITIAL" &&
      !isSubNodeType(node.type)
    )
      await recorder.skip(node.id);
  }

  await prisma.execution.update({
    where: { id: executionId },
    data: {
      status: ExecutionStatus.SUCCESS,
      completedAt: new Date(),
      output: JSON.parse(JSON.stringify(context)),
    },
  });

  return { context, lastOutput };
}

/** Errors arrive as Error instances inline, but as plain `{ message, stack }` objects from Inngest. */
export const describeError = (
  error: unknown,
): { message: string; stack?: string } => {
  if (error instanceof Error)
    return { message: error.message, stack: error.stack };
  if (error && typeof error === "object") {
    const { message, stack } = error as { message?: unknown; stack?: unknown };
    if (typeof message === "string" && message)
      return { message, stack: typeof stack === "string" ? stack : undefined };
    try {
      return { message: JSON.stringify(error) };
    } catch {
      // Circular or otherwise unserialisable: inspect still gives something readable.
      return { message: inspect(error, { depth: 2, breakLength: Infinity }) };
    }
  }
  return { message: String(error) };
};

export const markExecutionFailed = (executionId: string, error: unknown) => {
  const { message, stack } = describeError(error);
  return prisma.execution.update({
    where: { id: executionId },
    data: {
      status: ExecutionStatus.FAILED,
      error: message,
      errorStack: stack,
      completedAt: new Date(),
    },
  });
};
