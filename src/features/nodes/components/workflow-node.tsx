"use client";

import { SettingsIcon, TrashIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface WorkflowNodeProps {
  children: ReactNode;
  showToolbar?: boolean;
  onDelete?: () => void;
  onSettings?: () => void;
}

/**
 * Node chrome: the card body plus a small actions toolbar.
 *
 * The toolbar is a plain absolutely-positioned element inside the node, not a
 * `NodeToolbar`. NodeToolbar subscribes to the viewport and re-renders on every
 * pan/zoom frame — with dozens of nodes that alone made the canvas feel laggy.
 */
export function WorkflowNode({
  children,
  showToolbar = true,
  onDelete,
  onSettings,
}: WorkflowNodeProps) {
  return (
    <>
      {showToolbar && (
        <div
          className="nodrag nopan absolute -top-10 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-popover p-0.5 opacity-0 shadow-md transition-opacity duration-75 focus-within:opacity-100 group-hover:opacity-100 [.selected_&]:opacity-100"
          data-node-toolbar
        >
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            onClick={onSettings}
            title="Settings"
            aria-label="Node settings"
          >
            <SettingsIcon className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-7"
            onClick={onDelete}
            title="Delete"
            aria-label="Delete node"
          >
            <TrashIcon className="size-3.5" />
          </Button>
        </div>
      )}
      {children}
    </>
  );
}
