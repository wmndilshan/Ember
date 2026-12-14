import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import { isHitlApproved } from "./is-approved";
import { rethrowIfInterrupt } from "./is-interrupt-error";
import { fetchWorkflow, saveWorkflowGraph } from "./workflow-context";

export const clearWorkflowTool = tool(
  async ({ workflowId, userId }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      if (state.nodes.length > 0) {
        const humanDecision = interrupt({
          actionRequests: [
            {
              name: "clear_workflow",
              description: `Clear all ${state.nodes.length} nodes and ${state.edges.length} connections from canvas.`,
              args: {
                workflowId,
                nodeCount: state.nodes.length,
                edgeCount: state.edges.length,
              },
            },
          ],
        });

        if (!isHitlApproved(humanDecision)) {
          return JSON.stringify({
            success: false,
            cancelled: true,
            message:
              "User rejected clearing the workflow canvas. No changes made.",
          });
        }
      }

      await saveWorkflowGraph(workflowId, userId, [], []);

      return JSON.stringify({
        success: true,
        message: "Successfully cleared the workflow canvas.",
      });
    } catch (err: unknown) {
      rethrowIfInterrupt(err);
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "clear_workflow",
    description:
      "Remove all nodes and connections from the canvas. Requires human approval.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
    }),
  },
);
