import type { Edge, Node } from "@xyflow/react";

const dataRefIds = new WeakMap<object, number>();
let dataRefSeq = 1;

/** Stable id for a node.data object reference — no JSON.stringify. */
function dataRefId(data: unknown): number {
  if (!data || typeof data !== "object") return 0;
  const obj = data as object;
  let id = dataRefIds.get(obj);
  if (!id) {
    id = dataRefSeq++;
    dataRefIds.set(obj, id);
  }
  return id;
}

/**
 * Cheap structural fingerprint for dirty-checking during drag.
 * Uses position + edge topology + data object identity (dialog replaces data).
 */
export function canvasStructureKey(nodes: Node[], edges: Edge[]): string {
  let key = `n${nodes.length}|e${edges.length}|`;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    key += `${n.id}:${n.type ?? ""}:${Math.round(n.position.x)},${Math.round(n.position.y)}:d${dataRefId(n.data)};`;
  }
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    key += `${e.source}>${e.sourceHandle ?? ""}>${e.target}>${e.targetHandle ?? ""};`;
  }
  return key;
}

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
