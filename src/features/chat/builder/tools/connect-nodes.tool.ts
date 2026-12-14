import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createId } from "@paralleldrive/cuid2";
import { normalizeEdgeHandles } from "@/features/nodes/_shared/ai-graph";
import { isSubNodeType } from "@/features/nodes/_shared/subnode-types";
import { PROVIDERS } from "@/features/nodes/ai/provider-meta";
import { fetchWorkflow, saveWorkflowGraph } from "./workflow-context";

export const connectNodesTool = tool(
  async ({ workflowId, userId, sourceNodeId, targetNodeId, sourceHandle, targetHandle }) => {
    try {
      const state = await fetchWorkflow(workflowId, userId);
      if (!state) {
        return JSON.stringify({ error: `Workflow ${workflowId} not found.` });
      }

      const sourceNode = state.nodes.find((n) => n.id === sourceNodeId);
      const targetNode = state.nodes.find((n) => n.id === targetNodeId);

      if (!sourceNode) {
        return JSON.stringify({ error: `Source node with id "${sourceNodeId}" not found in workflow.` });
      }
      if (!targetNode) {
        return JSON.stringify({ error: `Target node with id "${targetNodeId}" not found in workflow.` });
      }

      const providerAction = PROVIDERS.find((p) => p.actionNode === sourceNode.type);
      if (
        providerAction &&
        (targetHandle === "ai_model" ||
          targetNode.type === "AI_AGENT" ||
          targetNode.type === "KNOWLEDGE_QA")
      ) {
        return JSON.stringify({
          error: `Cannot connect ${providerAction.label} action node to the Agent Model input. Use ${providerAction.modelNode} (“${providerAction.label} Chat Model”) with sourceHandle "ai-out" and targetHandle "ai_model".`,
        });
      }

      const handles = normalizeEdgeHandles(
        sourceNode.type,
        sourceHandle,
        targetHandle,
      );
      const fromOutput = handles.sourceHandle;
      const toInput = handles.targetHandle;

      if (
        (toInput === "ai_model" ||
          toInput === "ai_memory" ||
          toInput === "ai_tool") &&
        !isSubNodeType(sourceNode.type)
      ) {
        return JSON.stringify({
          error: `Target handle "${toInput}" only accepts Agent parts sub-nodes (e.g. LM_DEEPSEEK), not "${sourceNode.type}".`,
        });
      }

      // Check if connection already exists
      const exists = state.edges.some(
        (e) =>
          e.source === sourceNodeId &&
          e.target === targetNodeId &&
          (e.sourceHandle || "main") === fromOutput &&
          (e.targetHandle || "main") === toInput,
      );

      if (exists) {
        return JSON.stringify({
          success: true,
          message: `Connection between "${sourceNode.name}" and "${targetNode.name}" already exists.`,
        });
      }

      const newEdges = [
        ...state.edges,
        {
          id: createId(),
          source: sourceNodeId,
          target: targetNodeId,
          sourceHandle: fromOutput,
          targetHandle: toInput,
        },
      ];

      await saveWorkflowGraph(workflowId, userId, state.nodes, newEdges);

      return JSON.stringify({
        success: true,
        message: `Successfully connected "${sourceNode.name}" -> "${targetNode.name}" (${fromOutput} → ${toInput}).`,
      });
    } catch (err: unknown) {
      return JSON.stringify({ error: String(err) });
    }
  },
  {
    name: "connect_nodes",
    description:
      "Connect two nodes in the workflow. For AI Agent models use LM_* nodes with sourceHandle 'ai-out' and targetHandle 'ai_model'.",
    schema: z.object({
      workflowId: z.string().describe("ID of the workflow"),
      userId: z.string().describe("ID of the authenticated user"),
      sourceNodeId: z.string().describe("ID of the source node (providing data/trigger)"),
      targetNodeId: z.string().describe("ID of the target node (receiving data/executing next)"),
      sourceHandle: z
        .string()
        .optional()
        .default("main")
        .describe("Output handle id: 'main', 'true'/'false', or 'ai-out' for agent sub-nodes"),
      targetHandle: z
        .string()
        .optional()
        .default("main")
        .describe("Input handle id: 'main', or ai_model / ai_memory / ai_tool for agents"),
    }),
  },
);

