"use client";

import {
  AlertTriangleIcon,
  CheckIcon,
  LayersIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WorkflowHitlAction } from "../types";

export interface HitlApprovalCardProps {
  action: WorkflowHitlAction;
  resolved?: boolean;
  decision?: "approved" | "rejected";
  isPending?: boolean;
  onApprove: (action: WorkflowHitlAction) => void;
  onReject: (action: WorkflowHitlAction) => void;
}

const TITLE: Record<string, string> = {
  delete_node: "Delete node",
  clear_workflow: "Clear canvas",
  generate_full_workflow: "Apply workflow",
};

export const HitlApprovalCard = ({
  action,
  resolved = false,
  decision,
  isPending = false,
  onApprove,
  onReject,
}: HitlApprovalCardProps) => {
  const isDestructive =
    action.toolName === "clear_workflow" || action.toolName === "delete_node";
  const title =
    TITLE[action.toolName] || action.toolName.replace(/_/g, " ");

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-border/80 bg-background/80 shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <div className="flex items-center gap-1.5">
          {isDestructive ? (
            <AlertTriangleIcon className="size-3.5 text-destructive" />
          ) : (
            <LayersIcon className="size-3.5 text-primary" />
          )}
          <span className="text-xs font-medium text-foreground">{title}</span>
        </div>
        {resolved ? (
          <Badge
            variant={decision === "approved" ? "default" : "secondary"}
            className="text-[10px]"
          >
            {decision === "approved" ? "Applied" : "Dismissed"}
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-400"
          >
            Needs confirmation
          </Badge>
        )}
      </div>

      <div className="space-y-2 px-3 py-2.5">
        <p className="text-xs leading-relaxed text-muted-foreground">
          {action.summary}
        </p>

        {action.details?.addedNodes && action.details.addedNodes.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Nodes ({action.details.addedNodes.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {action.details.addedNodes.map((n, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] text-foreground"
                >
                  {n.name || n.type}
                </span>
              ))}
            </div>
          </div>
        )}

        {action.toolName === "clear_workflow" && (
          <p className="flex items-start gap-1.5 text-[11px] text-destructive">
            <Trash2Icon className="mt-0.5 size-3 shrink-0" />
            This removes every node and connection on the canvas.
          </p>
        )}
      </div>

      {!resolved && (
        <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-muted/30 px-3 py-2">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={isPending}
            onClick={() => onReject(action)}
          >
            <XIcon className="mr-1 size-3.5" />
            Cancel
          </Button>
          <Button
            size="sm"
            variant={isDestructive ? "destructive" : "default"}
            className="h-7 text-xs"
            disabled={isPending}
            onClick={() => onApprove(action)}
          >
            <CheckIcon className="mr-1 size-3.5" />
            {isDestructive ? "Confirm" : "Apply"}
          </Button>
        </div>
      )}
    </div>
  );
};
