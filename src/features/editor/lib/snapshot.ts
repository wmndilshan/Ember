import type { Edge, Node } from "@xyflow/react";

/** Full serialisation of the parts of the canvas that get saved (includes node data). */
export const snapshotCanvas = (nodes: Node[], edges: Edge[]) =>
  JSON.stringify({
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type,
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
      data: n.data,
    })),
    edges: edges.map((e) => [
      e.source,
      e.sourceHandle ?? null,
      e.target,
      e.targetHandle ?? null,
    ]),
  });
