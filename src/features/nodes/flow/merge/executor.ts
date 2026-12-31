import { specByType } from "@/features/nodes/registry/specs";
import type { NodeType } from "@/generated/prisma";
import { createExecutor, fail } from "../../_shared/executor";

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value as object).length === 0);

/** Read the value a node published into the workflow context. */
const publishedValue = (
  node: { type: string; data: Record<string, unknown> },
  context: Record<string, unknown>,
): unknown => {
  const explicit = node.data.variableName;
  const key =
    (typeof explicit === "string" && explicit) ||
    specByType.get(node.type as NodeType)?.defaultVariable;
  return key ? context[key] : undefined;
};

export const executor = createExecutor<{
  mode?: "append" | "combine" | "first";
}>({
  name: "merge",
  defaultVariable: "merge",
  run: async ({ data, nodeId, context, graph }) => {
    const incoming = graph.connections.filter((c) => c.toNodeId === nodeId);
    if (incoming.length < 2)
      fail("Merge: connect at least two nodes to this input");

    const values = incoming
      .map((connection) => {
        const source = graph.nodes.find((n) => n.id === connection.fromNodeId);
        return source ? publishedValue(source, context) : undefined;
      })
      .filter((value) => value !== undefined);

    if (!values.length)
      fail("Merge: none of the incoming nodes produced output");

    if (data.mode === "first") {
      const first = values.find((value) => !isEmpty(value));
      if (first === undefined) fail("Merge: every incoming value was empty");
      return { output: first };
    }

    if (data.mode === "combine") {
      const allObjects = values.every(
        (value) =>
          value !== null && typeof value === "object" && !Array.isArray(value),
      );
      if (allObjects)
        return { output: Object.assign({}, ...values.map((v) => v as object)) };
      const allArrays = values.every((value) => Array.isArray(value));
      if (allArrays) return { output: values.flat() };
      return { output: values };
    }

    return { output: { items: values, count: values.length } };
  },
});
