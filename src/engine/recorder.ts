import "server-only";
import { type Recorder, readSettings } from "@/features/nodes/_shared/executor";
import { specByType } from "@/features/nodes/registry/specs";
import type { Node } from "@/generated/prisma";
import { StepStatus } from "@/generated/prisma";
import prisma from "@/lib/db";

const toJson = (value: unknown) => {
  if (value === undefined) return undefined;
  // Strip anything that isn't JSON-serialisable before it reaches Prisma.
  return JSON.parse(JSON.stringify(value ?? null));
};

/** Persists per-node progress as ExecutionStep rows. */
export const createRecorder = (
  executionId: string,
  nodes: Pick<Node, "id" | "type" | "data">[],
): Recorder => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const describe = (nodeId: string) => {
    const node = byId.get(nodeId);
    const settings = readSettings(
      (node?.data ?? {}) as Record<string, unknown>,
    );
    return {
      nodeType: node?.type ?? "UNKNOWN",
      nodeName:
        settings.name ||
        specByType.get(node?.type as never)?.label ||
        node?.type ||
        "Node",
    };
  };

  return {
    start: async (nodeId) => {
      await prisma.executionStep.upsert({
        where: { executionId_nodeId: { executionId, nodeId } },
        create: {
          executionId,
          nodeId,
          ...describe(nodeId),
          status: StepStatus.RUNNING,
        },
        update: {
          status: StepStatus.RUNNING,
          startedAt: new Date(),
          finishedAt: null,
          error: null,
        },
      });
    },
    success: async (nodeId, output) => {
      await prisma.executionStep.update({
        where: { executionId_nodeId: { executionId, nodeId } },
        data: {
          status: StepStatus.SUCCESS,
          output: toJson(output),
          finishedAt: new Date(),
        },
      });
    },
    fail: async (nodeId, message) => {
      await prisma.executionStep.update({
        where: { executionId_nodeId: { executionId, nodeId } },
        data: {
          status: StepStatus.FAILED,
          error: message,
          finishedAt: new Date(),
        },
      });
    },
    skip: async (nodeId) => {
      await prisma.executionStep.upsert({
        where: { executionId_nodeId: { executionId, nodeId } },
        create: {
          executionId,
          nodeId,
          ...describe(nodeId),
          status: StepStatus.SKIPPED,
          finishedAt: new Date(),
        },
        update: {},
      });
    },
  };
};
