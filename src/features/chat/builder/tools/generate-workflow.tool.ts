import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createId } from "@paralleldrive/cuid2";
import { normalizeEdgeHandles } from "@/features/nodes/_shared/ai-graph";
import { specByType } from "@/features/nodes/registry/specs";
import type { NodeType } from "@/generated/prisma";
import {
  autoLayoutNodes,
  CanvasNode,
  CanvasEdge,
  fetchWorkflow,
  saveWorkflowGraph,
} from "./workflow-context";

export const generateWorkflowTool = tool(
  async ({ workflowId, userId, summary, nodes, edges, replaceExisting }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const idMap = new Map<string, string>();
      const preparedNodes: Array<{
        id: string;
        type: string;
        name: string;
        data?: Record<string, unknown>;
      }> = [];
      const skippedTypes: string[] = [];

      for (const rawNode of nodes) {
        const nodeType = rawNode.type as NodeType;
        const spec = specByType.get(nodeType);
        if (!spec) {
          skippedTypes.push(rawNode.type);
          continue;
        }

        const id = rawNode.id || createId();
        idMap.set(rawNode.id || rawNode.type, id);
        idMap.set(rawNode.type, id);

        preparedNodes.push({
          id,
          type: rawNode.type,
          name: rawNode.name || spec.label || rawNode.type,
          data: rawNode.data || {},
        });
      }

      if (preparedNodes.length === 0) {
        return JSON.stringify({
          success: false,
          error:
            skippedTypes.length > 0
              ? `No valid nodes to create. Unknown types: ${skippedTypes.join(", ")}`
              : "No nodes were provided.",
        });
      }

      const preparedEdges: CanvasEdge[] = [];
      const typeById = new Map(preparedNodes.map((n) => [n.id, n.type]));
      for (const edge of edges) {
        const source = idMap.get(edge.source) || edge.source;
        const target = idMap.get(edge.target) || edge.target;
        const sourceExists = preparedNodes.some((n) => n.id === source);
        const targetExists = preparedNodes.some((n) => n.id === target);
        if (sourceExists && targetExists) {
          const handles = normalizeEdgeHandles(
            typeById.get(source),
            edge.sourceHandle,
            edge.targetHandle,
          );
          preparedEdges.push({
            id: createId(),
            source,
            target,
            sourceHandle: handles.sourceHandle,
            targetHandle: handles.targetHandle,
          });
        }
      }

      const layoutedNodes = autoLayoutNodes(preparedNodes, preparedEdges);

      let finalNodes: CanvasNode[];
      let finalEdges: CanvasEdge[];

      if (replaceExisting) {
        finalNodes = layoutedNodes;
        finalEdges = preparedEdges;
      } else {
        const maxX =
          state.nodes.length > 0
            ? Math.max(...state.nodes.map((n) => n.position.x)) + 350
            : 0;
        const offsetNodes = layoutedNodes.map((n) => ({
          ...n,
          position: { x: n.position.x + maxX, y: n.position.y },
        }));

        finalNodes = [
          ...state.nodes.filter(
            (n) => n.type !== "INITIAL" || state.nodes.length > 1,
          ),
          ...offsetNodes,
        ];
        finalEdges = [...state.edges, ...preparedEdges];
      }

      const saved = await saveWorkflowGraph(
        workflowId,
        userId,
        finalNodes,
        finalEdges,
      );
      if (!saved) {
        return JSON.stringify({
          success: false,
          error: "Failed to save workflow to the database.",
        });
      }

      return JSON.stringify({
        success: true,
        applied: true,
        message: `Applied to canvas: ${preparedNodes.length} nodes and ${preparedEdges.length} connections.${
          summary ? ` ${summary}` : ""
        }`,
        nodeCount: finalNodes.length,
        edgeCount: finalEdges.length,
        nodes: preparedNodes.map((n) => ({ id: n.id, type: n.type, name: n.name })),
        skippedTypes: skippedTypes.length > 0 ? skippedTypes : undefined,
      });
    } catch (err: unknown) {
      return JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
  {
    name: "generate_full_workflow",
    description:
      "Build and immediately apply a complete workflow on the canvas (nodes, handles, and connections). Use this when creating a new automation from a description. Do not claim success until this tool returns success: true.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
      summary: z
        .string()
        .describe("A concise 1-sentence summary of what this workflow does"),
      replaceExisting: z
        .boolean()
        .optional()
        .default(true)
        .describe(
          "Whether to replace current canvas nodes or append alongside them",
        ),
      nodes: z
        .array(
          z.object({
            id: z
              .string()
              .optional()
              .describe("Local identifier for referencing in edges"),
            type: z
              .string()
              .describe("NodeType string, e.g. WEBHOOK_TRIGGER, OPENAI, SLACK"),
            name: z.string().optional().describe("Readable label"),
            data: z
              .record(z.string(), z.any())
              .optional()
              .describe("Config parameters for the node"),
          }),
        )
        .describe("The list of nodes to create"),
      edges: z
        .array(
          z.object({
            source: z.string().describe("ID of source node"),
            target: z.string().describe("ID of target node"),
            sourceHandle: z.string().optional().default("main"),
            targetHandle: z.string().optional().default("main"),
          }),
        )
        .describe("Connections between nodes"),
    }),
  },
);
