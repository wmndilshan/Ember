import { NodeType } from "@/generated/prisma";
import { specByType } from "../registry/specs";

type StepLike = {
  nodeId: string;
  status: string;
  output?: unknown;
};

type NodeLike = {
  id: string;
  type?: string | null;
  data?: Record<string, unknown> | null;
};

/**
 * Rebuild the workflow variable context from completed step outputs.
 * Used when `execution.output` is still empty (run in progress / failed)
 * so the Input pane can offer earlier-node values for {{variables}}.
 */
export const buildRunContextFromSteps = (
  steps: StepLike[] | undefined,
  nodes: NodeLike[],
): Record<string, unknown> => {
  if (!steps?.length) return {};

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const context: Record<string, unknown> = {};

  for (const step of steps) {
    if (step.status !== "SUCCESS" || step.output === undefined) continue;
    const node = byId.get(step.nodeId);
    if (!node?.type) continue;

    const spec = specByType.get(node.type as NodeType);
    if (!spec || spec.kind === "subnode") continue;

    // Triggers store the starting payload as their step display/output.
    if (spec.kind === "trigger") {
      if (step.output && typeof step.output === "object" && !Array.isArray(step.output)) {
        Object.assign(context, step.output as Record<string, unknown>);
      }
      continue;
    }

    const data = (node.data ?? {}) as Record<string, unknown>;
    const variableName =
      (typeof data.variableName === "string" && data.variableName.trim()) ||
      spec.defaultVariable;
    if (!variableName) continue;
    context[variableName] = step.output;
  }

  return context;
};

/** Prefer the final execution output; fall back to reconstructing from steps. */
export const resolveRunContext = (
  executionOutput: unknown,
  steps: StepLike[] | undefined,
  nodes: NodeLike[],
): Record<string, unknown> => {
  if (
    executionOutput &&
    typeof executionOutput === "object" &&
    !Array.isArray(executionOutput) &&
    Object.keys(executionOutput as object).length > 0
  ) {
    return executionOutput as Record<string, unknown>;
  }
  return buildRunContextFromSteps(steps, nodes);
};
