import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { TRIGGER_TYPES } from "@/engine/graph";
import type { NodeType } from "@/generated/prisma";
import { fetchWorkflow } from "./workflow-context";

export const validateWorkflowTool = tool(
  async ({ workflowId, userId }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const issues: string[] = [];
      const warnings: string[] = [];

      // Check triggers
      const triggers = state.nodes.filter((n) => TRIGGER_TYPES.has(n.type as NodeType));
      if (triggers.length === 0 && state.nodes.length > 0) {
        issues.push("Workflow has no trigger node (e.g. Manual, Webhook, Schedule, Google Form, Telegram, etc.).");
      }

      // Check orphaned nodes (not source or target of any edge, unless it's a single trigger)
      if (state.nodes.length > 1) {
        for (const node of state.nodes) {
          const hasConnection = state.edges.some(
            (e) => e.source === node.id || e.target === node.id,
          );
          if (!hasConnection) {
            warnings.push(`Node "${node.name}" (${node.type}) is not connected to any other node.`);
          }
        }
      }

      // Check AI Agent requirements
      const agents = state.nodes.filter((n) => n.type === "AI_AGENT");
      for (const agent of agents) {
        const hasModel = state.edges.some(
          (e) => e.target === agent.id && e.targetHandle === "ai_model",
        );
        if (!hasModel) {
          warnings.push(`AI Agent "${agent.name}" has no Language Model sub-node connected to its model handle.`);
        }
      }

      const isValid = issues.length === 0;

      return JSON.stringify({
        valid: isValid,
        nodeCount: state.nodes.length,
        edgeCount: state.edges.length,
        issues,
        warnings,
        statusMessage: isValid
          ? "Workflow is structurally valid and ready to run."
          : `Workflow has ${issues.length} critical issues.`,
      });
    } catch (err: unknown) {
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "validate_workflow",
    description: "Validate the workflow graph structure, checking triggers, connections, and required sub-nodes.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow to validate"),
      userId: z.string().describe("ID of the authenticated user"),
    }),
  },
);

