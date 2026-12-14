"use client";

import { createId } from "@paralleldrive/cuid2";
import { useReactFlow, type XYPosition } from "@xyflow/react";
import { useCallback } from "react";
import { toast } from "sonner";
import {
  HANDLE_FOR_KIND,
  isAiHandle,
  SUB_NODE_OUTPUT,
} from "@/features/nodes/_shared/ai-graph";
import { specByType } from "@/features/nodes/registry/specs";
import { DEFAULT_INPUT_ID, DEFAULT_OUTPUT } from "@/features/nodes/types";
import { NodeType } from "@/generated/prisma";

/**
 * Adds a node of the given type. With a position it is dropped there (drag & drop);
 * otherwise it lands near the viewport centre and, if a node is selected, is wired
 * to that node's first output.
 */
export const useAddNode = () => {
  const { getNodes, getEdges, setNodes, setEdges, screenToFlowPosition } =
    useReactFlow();

  return useCallback(
    (type: NodeType, dropPosition?: XYPosition) => {
      const spec = specByType.get(type);
      if (!spec) return;

      const nodes = getNodes();
      if (spec.unique && nodes.some((node) => node.type === type)) {
        toast.error(`Only one “${spec.label}” node is allowed per workflow`);
        return;
      }

      const hasInitial = nodes.some((node) => node.type === NodeType.INITIAL);
      if (hasInitial && spec.kind !== "trigger") {
        toast.error("Start by choosing a trigger");
        return;
      }

      const selected = nodes.find(
        (node) => node.selected && node.type !== NodeType.INITIAL,
      );
      const edges = getEdges();

      // A sub-node snaps under the selected node that has a matching free input.
      let subTarget:
        | { node: (typeof nodes)[number]; handle: string }
        | undefined;
      if (spec.kind === "subnode" && spec.subKind) {
        const handle = HANDLE_FOR_KIND[spec.subKind];
        const parents = selected
          ? [selected, ...nodes.filter((n) => n.id !== selected.id)]
          : nodes;
        const parent = parents.find((n) => {
          const input = specByType
            .get(n.type as NodeType)
            ?.inputs?.find((i) => i.id === handle);
          return (
            input &&
            (input.multiple ||
              !edges.some(
                (e) => e.target === n.id && e.targetHandle === handle,
              ))
          );
        });
        if (parent) subTarget = { node: parent, handle };
      }

      const slot = subTarget
        ? edges.filter(
            (e) => e.target === subTarget.node.id && isAiHandle(e.targetHandle),
          ).length
        : 0;
      const base =
        dropPosition ??
        (subTarget
          ? {
              x: subTarget.node.position.x - 60 + slot * 180,
              y: subTarget.node.position.y + 170,
            }
          : selected
            ? { x: selected.position.x + 260, y: selected.position.y }
            : screenToFlowPosition({
                x: window.innerWidth / 2 + (Math.random() - 0.5) * 120,
                y: window.innerHeight / 2 + (Math.random() - 0.5) * 120,
              }));

      const newNode = {
        id: createId(),
        type,
        data: {},
        position: base,
        selected: true,
      };

      setNodes((current) => {
        const cleared = current
          .filter((node) => node.type !== NodeType.INITIAL)
          .map((node) => ({ ...node, selected: false }));
        return [...cleared, newNode];
      });

      if (subTarget) {
        setEdges((current) => [
          ...current,
          {
            id: `${newNode.id}-${subTarget.node.id}`,
            source: newNode.id,
            sourceHandle: SUB_NODE_OUTPUT,
            target: subTarget.node.id,
            targetHandle: subTarget.handle,
          },
        ]);
      } else if (!dropPosition && selected && spec.kind === "action") {
        const sourceSpec = specByType.get(selected.type as NodeType);
        const sourceHandle = (sourceSpec?.outputs?.(selected.data as never) ?? [
          DEFAULT_OUTPUT,
        ])[0].id;
        const taken = edges.some(
          (edge) =>
            edge.source === selected.id && edge.sourceHandle === sourceHandle,
        );
        if (!taken && sourceSpec?.kind !== "subnode") {
          setEdges((current) => [
            ...current,
            {
              id: `${selected.id}-${newNode.id}`,
              source: selected.id,
              sourceHandle,
              target: newNode.id,
              targetHandle: DEFAULT_INPUT_ID,
            },
          ]);
        }
      }
    },
    [getNodes, getEdges, setNodes, setEdges, screenToFlowPosition],
  );
};
