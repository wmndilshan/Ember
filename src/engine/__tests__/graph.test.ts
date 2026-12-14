import { describe, expect, it } from "vitest";
import type { Connection, Node } from "@/generated/prisma";
import { topologicalSort } from "../graph";

const node = (id: string) => ({ id, type: "SET" }) as unknown as Node;
const edge = (from: string, to: string) =>
  ({ fromNodeId: from, toNodeId: to }) as unknown as Connection;
const ids = (nodes: Node[]) => nodes.map((n) => n.id);

describe("topologicalSort", () => {
  it("orders predecessors before successors", () => {
    const sorted = ids(
      topologicalSort(
        [node("c"), node("a"), node("b")],
        [edge("a", "b"), edge("b", "c")],
      ),
    );
    expect(sorted.indexOf("a")).toBeLessThan(sorted.indexOf("b"));
    expect(sorted.indexOf("b")).toBeLessThan(sorted.indexOf("c"));
  });

  it("keeps unconnected nodes instead of reporting a cycle", () => {
    const sorted = ids(
      topologicalSort([node("a"), node("b"), node("lonely")], [edge("a", "b")]),
    );
    expect(sorted).toHaveLength(3);
    expect(sorted).toContain("lonely");
  });

  it("handles several unconnected nodes next to a connected pair", () => {
    expect(
      topologicalSort(
        [node("a"), node("b"), node("x"), node("y")],
        [edge("a", "b")],
      ),
    ).toHaveLength(4);
  });

  it("returns the nodes untouched when nothing is connected", () => {
    expect(ids(topologicalSort([node("a"), node("b")], []))).toEqual([
      "a",
      "b",
    ]);
  });

  it("reports real cycles", () => {
    expect(() =>
      topologicalSort([node("a"), node("b")], [edge("a", "b"), edge("b", "a")]),
    ).toThrow(/cycle/i);
    expect(() => topologicalSort([node("a")], [edge("a", "a")])).toThrow(
      /cycle/i,
    );
  });

  it("drops edges to nodes that no longer exist without crashing", () => {
    expect(ids(topologicalSort([node("a")], [edge("a", "ghost")]))).toEqual([
      "a",
    ]);
  });
});
