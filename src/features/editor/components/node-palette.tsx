"use client";

import { useReactFlow } from "@xyflow/react";
import { useAtom } from "jotai";
import {
  ChevronRightIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
} from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { nodeSpecs } from "@/features/nodes/registry/specs";
import type { NodeGroup } from "@/features/nodes/types";
import { NodeType } from "@/generated/prisma";
import { cn } from "@/lib/utils";
import { useAddNode } from "../hooks/use-add-node";
import { paletteOpenAtom } from "../store/atoms";

export const NODE_DRAG_MIME = "application/ember-node";

const GROUP_ORDER: NodeGroup[] = [
  "Triggers",
  "Flow",
  "Data",
  "AI",
  "Agent parts",
  "Apps",
];

/** Docked, searchable node library. Drag items onto the canvas, or click to add. */
export const NodePalette = () => {
  const [open, setOpen] = useAtom(paletteOpenAtom);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const { getNodes } = useReactFlow();
  const addNode = useAddNode();

  const needsTrigger = getNodes().some(
    (node) => node.type === NodeType.INITIAL,
  );
  const normalized = query.trim().toLowerCase();
  const visible = nodeSpecs.filter(
    (spec) =>
      (!needsTrigger || spec.kind === "trigger") &&
      (!normalized ||
        spec.label.toLowerCase().includes(normalized) ||
        spec.description.toLowerCase().includes(normalized)),
  );

  if (!open) {
    return (
      <div className="h-full border-r bg-background p-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOpen(true)}
          title="Show nodes"
        >
          <PanelLeftOpenIcon className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <aside className="flex h-full min-h-0 w-72 shrink-0 flex-col border-r bg-background">
      <div className="flex shrink-0 items-center justify-between gap-2 p-3 pb-2">
        <div>
          <h2 className="text-sm font-semibold">
            {needsTrigger ? "Choose a trigger" : "Nodes"}
          </h2>
          <p className="text-xs text-muted-foreground">
            Drag onto the canvas or click to add
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOpen(false)}
          title="Hide nodes"
        >
          <PanelLeftCloseIcon className="size-4" />
        </Button>
      </div>
      <div className="relative shrink-0 px-3 pb-2">
        <SearchIcon className="pointer-events-none absolute left-5 top-2.5 size-4 text-muted-foreground" />
        <Input
          placeholder="Search nodes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-8"
        />
      </div>

      {/* The only scrolling region: it fills the space between the search box and the window bottom. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {GROUP_ORDER.map((group) => {
          const items = visible.filter((spec) => spec.group === group);
          if (!items.length) return null;
          // Searching always expands matching sections.
          const isCollapsed = !normalized && collapsed[group];
          return (
            <section key={group}>
              <button
                type="button"
                onClick={() =>
                  setCollapsed((c) => ({ ...c, [group]: !c[group] }))
                }
                className="sticky top-0 z-10 flex w-full items-center gap-1.5 border-b bg-background px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                aria-expanded={!isCollapsed}
              >
                <ChevronRightIcon
                  className={cn(
                    "size-3.5 transition-transform",
                    !isCollapsed && "rotate-90",
                  )}
                />
                {group}
                <span className="ml-auto rounded-full bg-muted px-1.5 text-[10px] font-medium normal-case">
                  {items.length}
                </span>
              </button>
              {!isCollapsed &&
                items.map((spec) => {
                  const Icon = spec.icon;
                  return (
                    <button
                      type="button"
                      key={spec.type}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(NODE_DRAG_MIME, spec.type);
                        event.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => addNode(spec.type)}
                      title={spec.description}
                      className={cn(
                        "flex w-full cursor-grab items-center gap-3 border-l-2 border-transparent px-3 py-2 text-left",
                        "hover:border-l-primary hover:bg-accent active:cursor-grabbing",
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-card">
                        {typeof Icon === "string" ? (
                          <Image
                            src={Icon}
                            alt=""
                            width={18}
                            height={18}
                            className="size-[18px] object-contain"
                          />
                        ) : (
                          <Icon className="size-4 text-muted-foreground" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {spec.label}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {spec.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
            </section>
          );
        })}
        {!visible.length && (
          <p className="px-3 pt-4 text-sm text-muted-foreground">
            No nodes match “{query}”.
          </p>
        )}
      </div>
    </aside>
  );
};
