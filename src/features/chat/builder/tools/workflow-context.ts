import prisma from "@/lib/db";
import { normalizeEdgeHandles } from "@/features/nodes/_shared/ai-graph";
import { specByType, nodeSpecs } from "@/features/nodes/registry/specs";
import type { NodeType } from "@/generated/prisma";
import { createId } from "@paralleldrive/cuid2";

export interface CanvasNode {
  id: string;
  type: string;
  name: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
}

export interface CanvasEdge {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface CurrentWorkflowState {
  id: string;
  name: string;
  active: boolean;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export async function fetchWorkflow(
  workflowId: string,
  userId: string,
): Promise<CurrentWorkflowState | null> {
  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId },
    include: { nodes: true, connections: true },
  });

  if (!workflow) return null;

  const nodes: CanvasNode[] = workflow.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    name: node.name,
    position: node.position as { x: number; y: number },
    data: (node.data as Record<string, unknown>) || {},
  }));

  const edges: CanvasEdge[] = workflow.connections.map((c) => ({
    id: c.id,
    source: c.fromNodeId,
    target: c.toNodeId,
    sourceHandle: c.fromOutput,
    targetHandle: c.toInput,
  }));

  return {
    id: workflow.id,
    name: workflow.name,
    active: workflow.active,
    nodes,
    edges,
  };
}

export async function saveWorkflowGraph(
  workflowId: string,
  userId: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): Promise<boolean> {
  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId },
  });
  if (!workflow) return false;

  await prisma.$transaction(async (tx) => {
    // Delete existing nodes and connections (cascade)
    await tx.node.deleteMany({
      where: { workflowId },
    });

    // Create nodes
    await tx.node.createMany({
      data: nodes.map((n) => ({
        id: n.id || createId(),
        workflowId,
        name: n.name || specByType.get(n.type as NodeType)?.label || n.type,
        type: n.type as NodeType,
        position: n.position || { x: 0, y: 0 },
        data: (n.data || {}) as any,
      })),
    });

    const typeById = new Map(nodes.map((n) => [n.id, n.type]));

    // Create connections (normalize agent sub-node handles like ai-out → ai_model)
    await tx.connection.createMany({
      data: edges.map((e) => {
        const handles = normalizeEdgeHandles(
          typeById.get(e.source),
          e.sourceHandle,
          e.targetHandle,
        );
        return {
          workflowId,
          fromNodeId: e.source,
          toNodeId: e.target,
          fromOutput: handles.sourceHandle,
          toInput: handles.targetHandle,
        };
      }),
    });

    await tx.workflow.update({
      where: { id: workflowId },
      data: { updatedAt: new Date() },
    });
  });

  return true;
}

/**
 * Automatically calculates visual layout coordinates for a list of sequential
 * and branched nodes so they don't overlap on the canvas.
 */
export function autoLayoutNodes(
  nodes: Array<{ id: string; type: string; name?: string; data?: Record<string, unknown> }>,
  edges: Array<{ source: string; target: string; sourceHandle?: string; targetHandle?: string }>,
): CanvasNode[] {
  const SPACING_X = 320;
  const SPACING_Y = 160;
  const START_X = 100;
  const START_Y = 200;

  // Build adjacency
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();

  for (const node of nodes) {
    inDegree.set(node.id, 0);
    outgoing.set(node.id, []);
  }

  for (const edge of edges) {
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  }

  // Find root nodes (inDegree === 0)
  const roots = nodes.filter((n) => (inDegree.get(n.id) || 0) === 0);
  if (roots.length === 0 && nodes.length > 0) {
    roots.push(nodes[0]);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const visited = new Set<string>();

  let currentY = START_Y;

  for (const root of roots) {
    const queue: Array<{ id: string; depth: number; branch: number }> = [
      { id: root.id, depth: 0, branch: 0 },
    ];

    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      const { id, depth, branch } = item;
      if (visited.has(id)) continue;
      visited.add(id);

      positions.set(id, {
        x: START_X + depth * SPACING_X,
        y: currentY + branch * SPACING_Y,
      });

      const targets = outgoing.get(id) || [];
      targets.forEach((targetId, index) => {
        if (!visited.has(targetId)) {
          queue.push({ id: targetId, depth: depth + 1, branch: index });
        }
      });
    }

    currentY += SPACING_Y * 2;
  }

  // Position any remaining disconnected nodes
  let unplacedIndex = 0;
  for (const node of nodes) {
    if (!positions.has(node.id)) {
      positions.set(node.id, {
        x: START_X + unplacedIndex * SPACING_X,
        y: currentY + 150,
      });
      unplacedIndex++;
    }
  }

  return nodes.map((node) => ({
    id: node.id,
    type: node.type,
    name: node.name || specByType.get(node.type as NodeType)?.label || node.type,
    position: positions.get(node.id) || { x: START_X, y: START_Y },
    data: node.data || {},
  }));
}

