import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createId } from "@paralleldrive/cuid2";
import { specByType } from "@/features/nodes/registry/specs";
import type { NodeType } from "@/generated/prisma";
import { fetchWorkflow, saveWorkflowGraph } from "./workflow-context";

export const addNodeTool = tool(
  async ({ workflowId, userId, type, name, position, data }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const spec = specByType.get(type as NodeType);
      if (!spec) {
        return JSON.stringify({
          error: `Unknown node type "${type}". Use get_available_node_types to see valid types.`,
        });
      }

      // Filter out INITIAL node if canvas only had initial
      const currentNodes = state.nodes.filter(
        (n) => n.type !== "INITIAL" || state.nodes.length > 1,
      );

      // Default position if not provided: place to the right of the rightmost node
      let pos = position;
      if (!pos) {
        if (currentNodes.length === 0) {
          pos = { x: 100, y: 200 };
        } else {
          const maxX = Math.max(...currentNodes.map((n) => n.position.x));
          pos = { x: maxX + 320, y: 200 };
        }
      }

      const newNodeId = createId();
      const nodeName = name || spec.label;

      const newNodes = [
        ...currentNodes,
        {
          id: newNodeId,
          type,
          name: nodeName,
          position: pos,
          data: data || {},
        },
      ];

      await saveWorkflowGraph(workflowId, userId, newNodes, state.edges);

      return JSON.stringify({
        success: true,
        message: `Successfully added node "${nodeName}" (${type}) to the workflow.`,
        node: {
          id: newNodeId,
          type,
          name: nodeName,
          position: pos,
        },
      });
    } catch (err: unknown) {
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "add_node",
    description: "Add a new node to the workflow canvas.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
      type: z.string().describe("Type of node, e.g. MANUAL_TRIGGER, OPENAI, HTTP_REQUEST, SLACK"),
      name: z.string().optional().describe("User-friendly label/title for this node"),
      position: z
        .object({
          x: z.number(),
          y: z.number(),
        })
        .optional()
        .describe("Canvas X and Y coordinates"),
      data: z.record(z.string(), z.any()).optional().describe("Configuration parameters for the node"),
    }),
  },
);

