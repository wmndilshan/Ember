"use client";

import {
  type Node,
  type NodeProps,
  useReactFlow,
  useUpdateNodeInternals,
} from "@xyflow/react";
import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { NodeType } from "@/generated/prisma";
import { specByType } from "../registry/specs";
import { DEFAULT_OUTPUT, type NodeData } from "../types";
import { BaseWorkflowNode } from "./base-workflow-node";
import { useNodeStatus } from "./run-state";

// The settings dialog is large (forms, editors, JSON tree) and only needed once a node is opened.
const NodeDialog = dynamic(
  () => import("./node-dialog").then((m) => m.NodeDialog),
  { ssr: false },
);

/** One React Flow component renders every node type from its spec. */
export const GenericNode = memo((props: NodeProps<Node<NodeData>>) => {
  const spec = specByType.get(props.type as NodeType);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Keep the dialog mounted after the first open so closing it animates and reopening is instant.
  const [dialogMounted, setDialogMounted] = useState(false);
  const { setNodes } = useReactFlow();
  const updateNodeInternals = useUpdateNodeInternals();
  const status = useNodeStatus(props.id);

  const outputs = useMemo(
    () => spec?.outputs?.(props.data) ?? [DEFAULT_OUTPUT],
    [spec, props.data],
  );
  const outputKey = useMemo(
    () => outputs.map((o) => o.id).join(","),
    [outputs],
  );

  // Dynamic handles (e.g. Switch cases) must be re-measured when they change.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on handle ids
  useEffect(() => {
    updateNodeInternals(props.id);
  }, [outputKey, props.id, updateNodeInternals]);

  const handleSubmit = useCallback(
    (values: NodeData) => {
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === props.id
            ? { ...node, data: { ...node.data, ...values } }
            : node,
        ),
      );
    },
    [props.id, setNodes],
  );

  const onSettings = useCallback(() => {
    setDialogMounted(true);
    setDialogOpen(true);
  }, []);

  if (!spec) return null;

  const name =
    (props.data.__settings as { name?: string } | undefined)?.name ||
    spec.label;
  const description = spec.summary?.(props.data) ?? "Not configured";

  return (
    <>
      {dialogMounted && (
        <NodeDialog
          spec={spec}
          nodeId={props.id}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          data={props.data}
          onSubmit={handleSubmit}
        />
      )}
      <BaseWorkflowNode
        id={props.id}
        kind={spec.kind}
        icon={spec.icon}
        name={name}
        description={description}
        status={status}
        outputs={outputs}
        inputs={spec.inputs}
        onSettings={onSettings}
      />
    </>
  );
});

GenericNode.displayName = "GenericNode";
