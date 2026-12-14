import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import { isHitlApproved } from "./is-approved";
import { rethrowIfInterrupt } from "./is-interrupt-error";
import { fetchWorkflow, saveWorkflowGraph } from "./workflow-context";

export const deleteNodeTool = tool(
  async ({ workflowId, userId, nodeId }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const target = state.nodes.find((n) => n.id === nodeId);
      if (!target) {
        return JSON.stringify({
          error: `Node with id "${nodeId}" not found in workflow.`,
        });
      }

      const humanDecision = interrupt({
        actionRequests: [
          {
            name: "delete_node",
            description: `Confirm deleting node "${target.name}" (${target.type}) and all its connections.`,
            args: {
              workflowId,
              nodeId,
              nodeName: target.name,
              nodeType: target.type,
            },
          },
        ],
      });

      if (!isHitlApproved(humanDecision)) {
        return JSON.stringify({
          success: false,
          cancelled: true,
          message: `User rejected deletion of node "${target.name}". No changes were made.`,
        });
      }

      const remainingNodes = state.nodes.filter((n) => n.id !== nodeId);
      const remainingEdges = state.edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId,
      );

      await saveWorkflowGraph(workflowId, userId, remainingNodes, remainingEdges);

      return JSON.stringify({
        success: true,
        message: `Successfully deleted node "${target.name}" and removed all its connections.`,
        deletedNodeId: nodeId,
      });
    } catch (err: unknown) {
      rethrowIfInterrupt(err);
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "delete_node",
    description:
      "Delete a node from the workflow and remove all its connections. Requires human approval before executing.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
      nodeId: z.string().describe("ID of the node to delete"),
    }),
  },
);
