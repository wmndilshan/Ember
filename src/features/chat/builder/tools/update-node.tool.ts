import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { fetchWorkflow, saveWorkflowGraph } from "./workflow-context";

export const updateNodeTool = tool(
  async ({ workflowId, userId, nodeId, name, data, position }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const nodeIndex = state.nodes.findIndex((n) => n.id === nodeId);
      if (nodeIndex === -1) {
        return JSON.stringify({ error: `Node with id "${nodeId}" not found in workflow.` });
      }

      const current = state.nodes[nodeIndex];
      const updatedNodes = [...state.nodes];

      updatedNodes[nodeIndex] = {
        ...current,
        name: name !== undefined ? name : current.name,
        position: position !== undefined ? position : current.position,
        data: data !== undefined ? { ...current.data, ...data } : current.data,
      };

      await saveWorkflowGraph(workflowId, userId, updatedNodes, state.edges);

      return JSON.stringify({
        success: true,
        message: `Successfully updated configuration for node "${updatedNodes[nodeIndex].name}".`,
        node: updatedNodes[nodeIndex],
      });
    } catch (err: unknown) {
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "update_node_config",
    description: "Update the configuration parameters, name, or position of an existing node in the workflow.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
      nodeId: z.string().describe("ID of the node to update"),
      name: z.string().optional().describe("New label/title for the node"),
      data: z.record(z.string(), z.any()).optional().describe("Configuration properties to merge into node data"),
      position: z.object({ x: z.number(), y: z.number() }).optional().describe("New canvas position"),
    }),
  },
);

