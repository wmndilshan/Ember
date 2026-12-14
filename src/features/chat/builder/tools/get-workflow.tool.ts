import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { fetchWorkflow } from "./workflow-context";

export const getWorkflowTool = tool(
  async ({ workflowId, userId }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow with id ${workflowId} not found.` });
      }
      return JSON.stringify({
        id: state.id,
        name: state.name,
        active: state.active,
        nodeCount: state.nodes.length,
        edgeCount: state.edges.length,
        nodes: state.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          name: n.name,
          position: n.position,
          data: n.data,
        })),
        edges: state.edges.map((e) => ({
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
        })),
      });
    } catch (err: unknown) {
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "get_current_workflow",
    description: "Inspect the current nodes, configurations, and connections of the workflow on the canvas.",
    schema: z.object({
      workflowId: z.string().describe("The ID of the workflow to inspect"),
      userId: z.string().describe("The ID of the authenticated user"),
    }),
  },
);

