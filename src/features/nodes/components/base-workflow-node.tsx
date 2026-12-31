"use client";

import { Position, useReactFlow } from "@xyflow/react";
import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import { memo, type ReactNode, useCallback } from "react";
import { BaseHandle } from "@/components/react-flow/base-handle";
import { BaseNode, BaseNodeContent } from "@/components/react-flow/base-node";
import {
  type NodeStatus,
  NodeStatusIndicator,
} from "@/components/react-flow/node-status-indicator";
import { cn } from "@/lib/utils";
import { SUB_NODE_OUTPUT } from "../_shared/ai-graph";
import {
  DEFAULT_INPUT_ID,
  DEFAULT_OUTPUT,
  type NodeOutput,
  type SubInput,
} from "../types";
import { WorkflowNode } from "./workflow-node";

interface BaseWorkflowNodeProps {
  id: string;
  kind: "trigger" | "action" | "subnode";
  icon: LucideIcon | string;
  name: string;
  description?: string;
  status?: NodeStatus;
  outputs?: NodeOutput[];
  /** Bottom handles that accept sub-nodes (AI Agent). */
  inputs?: SubInput[];
  children?: ReactNode;
  onSettings?: () => void;
}

export const BaseWorkflowNode = memo(
  ({
    id,
    kind,
    icon: Icon,
    name,
    description,
    status = "initial",
    outputs = [DEFAULT_OUTPUT],
    inputs,
    children,
    onSettings,
  }: BaseWorkflowNodeProps) => {
    const { setNodes, setEdges } = useReactFlow();
    const isTrigger = kind === "trigger";
    const isSub = kind === "subnode";
    const hasInputs = !!inputs?.length;

    const handleDelete = useCallback(() => {
      setNodes((nodes) => nodes.filter((node) => node.id !== id));
      setEdges((edges) =>
        edges.filter((edge) => edge.source !== id && edge.target !== id),
      );
    }, [id, setNodes, setEdges]);

    return (
      <WorkflowNode onDelete={handleDelete} onSettings={onSettings}>
        <NodeStatusIndicator
          status={status}
          variant="border"
          className={isTrigger ? "rounded-l-2xl" : undefined}
        >
          <BaseNode
            status={status}
            onDoubleClick={onSettings}
            className={cn(
              "group min-w-[150px]",
              isTrigger && "rounded-l-2xl",
              isSub && "rounded-full",
              hasInputs && "min-h-14 min-w-[190px] pb-4",
            )}
          >
            <BaseNodeContent className="gap-0.5 p-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background">
                  {typeof Icon === "string" ? (
                    <Image src={Icon} alt={name} width={14} height={14} />
                  ) : (
                    <Icon className="size-3.5 text-muted-foreground" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs leading-tight font-medium">
                    {name}
                  </p>
                  {description && (
                    <p className="truncate text-[11px] leading-tight text-muted-foreground">
                      {description}
                    </p>
                  )}
                </div>
              </div>
              {children}
              {!isTrigger && !isSub && (
                <BaseHandle
                  id={DEFAULT_INPUT_ID}
                  type="target"
                  position={Position.Left}
                />
              )}
              {isSub && (
                <BaseHandle
                  id={SUB_NODE_OUTPUT}
                  type="source"
                  position={Position.Top}
                  className="!size-3 !border-primary !bg-primary/30"
                />
              )}
              {inputs?.map((input, index) => (
                <BaseHandle
                  key={input.id}
                  id={input.id}
                  type="target"
                  position={Position.Bottom}
                  style={{
                    left: `${((index + 1) / (inputs.length + 1)) * 100}%`,
                  }}
                  className="!size-3 !rounded-[3px] !border-primary !bg-primary/30"
                >
                  <span className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-muted-foreground">
                    {input.label}
                    {input.required && (
                      <span className="text-destructive">*</span>
                    )}
                  </span>
                </BaseHandle>
              ))}
              {!isSub &&
                outputs.map((output, index) => {
                  const top =
                    outputs.length > 1
                      ? `${((index + 1) / (outputs.length + 1)) * 100}%`
                      : undefined;
                  return (
                    <BaseHandle
                      key={output.id}
                      id={output.id}
                      type="source"
                      position={Position.Right}
                      style={top ? { top } : undefined}
                    >
                      {output.label && outputs.length > 1 && (
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 whitespace-nowrap text-[10px] text-muted-foreground">
                          {output.label}
                        </span>
                      )}
                    </BaseHandle>
                  );
                })}
            </BaseNodeContent>
          </BaseNode>
        </NodeStatusIndicator>
      </WorkflowNode>
    );
  },
);

BaseWorkflowNode.displayName = "BaseWorkflowNode";
