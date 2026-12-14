import type { NodeTypes } from "@xyflow/react";
import { InitialNode } from "@/features/editor/components/initial-node";
import { NodeType } from "@/generated/prisma";
import { GenericNode } from "../components/generic-node";
import { nodeSpecs } from "./specs";

/** React Flow `nodeTypes`: the INITIAL placeholder plus a GenericNode per spec. */
export const nodeTypes: NodeTypes = {
  [NodeType.INITIAL]: InitialNode,
  ...Object.fromEntries(nodeSpecs.map((spec) => [spec.type, GenericNode])),
};
