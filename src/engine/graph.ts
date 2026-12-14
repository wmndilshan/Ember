import toposort from "toposort";
import type { Connection, Node } from "@/generated/prisma";
import { NodeType } from "@/generated/prisma";

export const TRIGGER_TYPES: ReadonlySet<NodeType> = new Set([
  NodeType.MANUAL_TRIGGER,
  NodeType.WEBHOOK_TRIGGER,
  NodeType.SCHEDULE_TRIGGER,
  NodeType.GOOGLE_FORM_TRIGGER,
  NodeType.STRIPE_TRIGGER,
  NodeType.WHATSAPP_TRIGGER,
  NodeType.TELEGRAM_TRIGGER,
  NodeType.CHAT_TRIGGER,
]);

/** Order nodes so every node comes after all of its predecessors. Throws on cycles. */
export const topologicalSort = (
  nodes: Node[],
  connections: Connection[],
): Node[] => {
  if (connections.length === 0) return nodes;

  // Ignore edges that point at missing nodes; the sorter rejects them.
  const known = new Set(nodes.map((n) => n.id));
  const edges: [string, string][] = connections
    .filter((c) => known.has(c.fromNodeId) && known.has(c.toNodeId))
    .map((c) => [c.fromNodeId, c.toNodeId]);

  let sortedIds: string[];
  try {
    // `toposort.array` takes the full node list, so unconnected nodes are included without
    // self-edges (a self-edge is itself a cycle).
    sortedIds = toposort.array(
      nodes.map((n) => n.id),
      edges,
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("Cyclic")) {
      throw new Error("Workflow contains a cycle");
    }
    throw error;
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  return sortedIds.flatMap((id) => byId.get(id) ?? []);
};
