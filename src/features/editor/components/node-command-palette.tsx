"use client";

import { useStore } from "@xyflow/react";
import { SearchIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { nodeSpecs } from "@/features/nodes/registry/specs";
import type { NodeSpec } from "@/features/nodes/types";
import { NodeType } from "@/generated/prisma";
import { cn } from "@/lib/utils";
import { useAddNode } from "../hooks/use-add-node";

const MAX_RESULTS = 12;

/** Ctrl/⌘+K node search — the fastest way to add a node without leaving the keyboard. */
export const NodeCommandPalette = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const addNode = useAddNode();

  const hasTrigger = useStore((state) =>
    state.nodes.some((node) => node.type === NodeType.INITIAL),
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodeSpecs
      .filter((spec) => {
        if (hasTrigger && spec.kind !== "trigger") return false;
        if (!q) return true;
        return `${spec.label} ${spec.description} ${spec.group}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, MAX_RESULTS);
  }, [query, hasTrigger]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the highlight when the query changes
  useEffect(() => setActiveIndex(0), [query]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only re-run when the dialog opens
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    // Focus after the dialog mounts its contents.
    const id = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [open]);

  // Keep the highlighted row in view while arrowing through the list.
  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector<HTMLElement>(
      "[data-active='true']",
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const pick = (spec: NodeSpec) => {
    addNode(spec.type);
    setQuery("");
    onOpenChange(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      const spec = results[activeIndex];
      if (spec) {
        event.preventDefault();
        pick(spec);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Add a node</DialogTitle>
        <DialogDescription className="sr-only">
          Search the node library and add the selected node to the canvas.
        </DialogDescription>
        <div className="relative border-b">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={hasTrigger ? "Search nodes…" : "Search triggers…"}
            className="h-12 rounded-none border-0 bg-transparent pl-9 pr-12 text-sm shadow-none focus-visible:ring-0"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            esc
          </kbd>
        </div>

        <div
          ref={listRef}
          className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5"
        >
          {results.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              No nodes match “{query}”.
            </p>
          )}
          {results.map((spec, index) => {
            const Icon = spec.icon;
            const active = index === activeIndex;
            return (
              <button
                key={spec.type}
                type="button"
                data-active={active}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(spec)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left",
                  active && "bg-accent",
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-card">
                  {typeof Icon === "string" ? (
                    <Image
                      src={Icon}
                      alt=""
                      width={16}
                      height={16}
                      className="size-4 object-contain"
                    />
                  ) : (
                    <Icon className="size-4 text-muted-foreground" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {spec.label}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {spec.description}
                  </span>
                </span>
                <span className="shrink-0 rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {spec.group}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 border-t bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border bg-background px-1">↑</kbd>{" "}
            <kbd className="rounded border bg-background px-1">↓</kbd> navigate
          </span>
          <span>
            <kbd className="rounded border bg-background px-1">↵</kbd> add node
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
};
