/** Client-safe helpers for the AI Agent's sub-node connections. */

import { subNodeKind } from "./subnode-types";

export type GraphNode = {
  id: string;
  type: string;
  data: Record<string, unknown>;
};
export type GraphConnection = {
  fromNodeId: string;
  toNodeId: string;
  fromOutput: string;
  toInput: string;
};
export type WorkflowGraph = {
  nodes: GraphNode[];
  connections: GraphConnection[];
};

/** Handle ids on the parent node that sub-nodes connect into. */
export const AI_HANDLES = {
  model: "ai_model",
  memory: "ai_memory",
  tool: "ai_tool",
} as const;
export type AiHandle = (typeof AI_HANDLES)[keyof typeof AI_HANDLES];

/** Output handle id every sub-node exposes. */
export const SUB_NODE_OUTPUT = "ai-out";

/** Legacy / LLM-generated aliases we still accept and rewrite to `ai-out`. */
const SUB_NODE_OUTPUT_ALIASES = new Set([
  SUB_NODE_OUTPUT,
  "ai_subnode",
  "ai-subnode",
  "subnode",
]);

export const isAiHandle = (handle?: string | null): handle is AiHandle =>
  !!handle && (Object.values(AI_HANDLES) as string[]).includes(handle);

export const isSubNodeOutputHandle = (handle?: string | null): boolean =>
  !!handle && SUB_NODE_OUTPUT_ALIASES.has(handle);

export const EMPTY_GRAPH: WorkflowGraph = { nodes: [], connections: [] };

/** Sub-nodes connected into `nodeId` at the given handle, in connection order. */
export const connectedSubNodes = (
  graph: WorkflowGraph,
  nodeId: string,
  handle: AiHandle,
): GraphNode[] =>
  graph.connections
    .filter((c) => c.toNodeId === nodeId && c.toInput === handle)
    .flatMap((c) => graph.nodes.find((n) => n.id === c.fromNodeId) ?? []);

/** The parent handle each kind of sub-node connects to. */
export const HANDLE_FOR_KIND = {
  model: AI_HANDLES.model,
  memory: AI_HANDLES.memory,
  tool: AI_HANDLES.tool,
} as const;

/**
 * Normalize handles for edges that involve agent sub-nodes (chat models, memory, tools).
 * Fixes common mistakes like sourceHandle="main" or the legacy "ai_subnode" id.
 */
export const normalizeEdgeHandles = (
  sourceType: string | null | undefined,
  sourceHandle?: string | null,
  targetHandle?: string | null,
): { sourceHandle: string; targetHandle: string } => {
  const kind = subNodeKind(sourceType);
  if (kind) {
    const expected = HANDLE_FOR_KIND[kind];
    return {
      sourceHandle: SUB_NODE_OUTPUT,
      targetHandle: isAiHandle(targetHandle) ? targetHandle : expected,
    };
  }
  return {
    sourceHandle: sourceHandle || "main",
    targetHandle: targetHandle || "main",
  };
};

/**
 * Whether a proposed connection into an agent AI handle is valid for this source node type.
 * When `targetHandle` is missing (dropped near the node), the expected handle for the
 * sub-node kind is assumed so DeepSeek Chat Model → Agent Model still connects.
 */
export const resolveAiSubConnection = (args: {
  sourceType?: string | null;
  targetInputs?: { id: string; multiple?: boolean }[];
  sourceHandle?: string | null;
  targetHandle?: string | null;
  /** True when the target handle already has a non-multiple connection. */
  isOccupied?: (handle: string) => boolean;
}): { sourceHandle: string; targetHandle: string } | null => {
  const kind = subNodeKind(args.sourceType);
  if (!kind) {
    if (isAiHandle(args.targetHandle)) return null;
    return {
      sourceHandle: args.sourceHandle || "main",
      targetHandle: args.targetHandle || "main",
    };
  }

  const expected = HANDLE_FOR_KIND[kind];
  const targetHandle = isAiHandle(args.targetHandle)
    ? args.targetHandle
    : expected;
  if (targetHandle !== expected) return null;

  const input = args.targetInputs?.find((i) => i.id === expected);
  if (!input) return null;
  if (!input.multiple && args.isOccupied?.(expected)) return null;

  // Accept missing / aliased source handles from the model node.
  if (
    args.sourceHandle &&
    !isSubNodeOutputHandle(args.sourceHandle) &&
    args.sourceHandle !== "main"
  ) {
    return null;
  }

  return { sourceHandle: SUB_NODE_OUTPUT, targetHandle: expected };
};
