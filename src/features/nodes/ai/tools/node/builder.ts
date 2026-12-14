import "server-only";
import { tool } from "ai";
import z from "zod";
import { inlineStep } from "@/engine/inline-step";
import type { NodeType } from "@/generated/prisma";
import { fail, noopRecorder, requireFields } from "../../../_shared/executor";
import type { KeyValueRow } from "../../../types";
import type { BuildContext, ToolRuntime } from "../../subnodes/types";
import { TOOL_NODE_TYPES } from "./spec";

export const buildNodeTool = async (
  ctx: BuildContext,
): Promise<ToolRuntime> => {
  const data = ctx.data as {
    toolName?: string;
    description?: string;
    nodeType?: NodeType;
    inputs?: KeyValueRow[];
    parameters?: string;
  };
  requireFields("Node Tool", data, {
    toolName: "Tool name",
    description: "Description",
    nodeType: "Node to run",
    parameters: "Node settings",
  });
  if (!TOOL_NODE_TYPES.some((n) => n.value === data.nodeType))
    fail(`Node Tool: ${data.nodeType} cannot be used as a tool`);

  let parameters: Record<string, unknown>;
  try {
    parameters = JSON.parse(data.parameters as string);
  } catch {
    return fail("Node Tool: the node settings are not valid JSON");
  }

  const rows = (data.inputs ?? []).filter((r) => r?.key?.trim());
  const shape = Object.fromEntries(
    rows.map((r) => [r.key.trim(), z.string().describe(r.value || r.key)]),
  );

  return {
    name: data.toolName as string,
    tool: tool({
      description: data.description as string,
      inputSchema: z.object(shape),
      execute: async (input) => {
        try {
          // Imported lazily: the registry imports the agent, which imports this builder.
          const { getExecutor } = await import("../../../registry/executors");
          const result = await getExecutor(data.nodeType as NodeType)({
            data: parameters,
            nodeId: ctx.nodeId,
            userId: ctx.userId,
            workflowId: ctx.workflowId,
            graph: ctx.graph,
            context: { ...ctx.context, input },
            step: inlineStep,
            recorder: noopRecorder,
          });
          return { ok: true, result: result.output ?? null };
        } catch (error) {
          return {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }),
  };
};
