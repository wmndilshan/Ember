"use client";

import { useStore } from "@xyflow/react";
import { useAtom } from "jotai";
import {
  ChevronRightIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import Image from "next/image";
import { memo, useCallback, useMemo, useState } from "react";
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

type Category = "All" | NodeGroup;

const CATEGORIES: Category[] = ["All", ...GROUP_ORDER];

/** Pre-normalised search haystack per spec (built once). */
const SEARCH_INDEX = new Map(
  nodeSpecs.map((spec) => [
    spec.type,
    `${spec.label} ${spec.description}`.toLowerCase(),
  ]),
);

const PaletteItem = memo<{
  spec: (typeof nodeSpecs)[number];
  onAdd: (type: NodeType) => void;
}>(({ spec, onAdd }) => {
  const Icon = spec.icon;
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(NODE_DRAG_MIME, spec.type);
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onAdd(spec.type)}
      title={spec.description}
      className={cn(
        "flex w-full cursor-grab items-center gap-2.5 border-l-2 border-transparent px-3 py-1.5 text-left",
        "hover:border-l-primary hover:bg-accent active:cursor-grabbing",
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md border bg-card">
        {typeof Icon === "string" ? (
          <Image
            src={Icon}
            alt=""
            width={16}
            height={16}
            className="size-4 object-contain"
          />
        ) : (
          <Icon className="size-3.5 text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] leading-tight font-medium">
          {spec.label}
        </span>
        <span className="block truncate text-[11px] leading-tight text-muted-foreground">
          {spec.description}
        </span>
      </span>
    </button>
  );
});
PaletteItem.displayName = "PaletteItem";

/** Docked, searchable node library. Drag items onto the canvas, or click to add. */
export const NodePalette = () => {
  const [open, setOpen] = useAtom(paletteOpenAtom);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [category, setCategory] = useState<Category>("All");
  const addNode = useAddNode();

  // Subscribe to whether a trigger exists instead of reading getNodes() during
  // render (which is stale) — this only re-renders when the boolean flips.
  const hasTrigger = useStore((state) =>
    state.nodes.some((node) => node.type === NodeType.INITIAL),
  );

  const normalized = query.trim().toLowerCase();

  const visible = useMemo(
    () =>
      nodeSpecs.filter((spec) => {
        if (hasTrigger && spec.kind !== "trigger") return false;
        if (category !== "All" && spec.group !== category) return false;
        if (!normalized) return true;
        return SEARCH_INDEX.get(spec.type)?.includes(normalized) ?? false;
      }),
    [hasTrigger, category, normalized],
  );

  const grouped = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        items: visible.filter((spec) => spec.group === group),
      })).filter((section) => section.items.length > 0),
    [visible],
  );

  const handleAdd = useCallback((type: NodeType) => addNode(type), [addNode]);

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
            {hasTrigger ? "Choose a trigger" : "Nodes"}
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
        <SearchIcon className="pointer-events-none absolute top-2.5 left-5 size-4 text-muted-foreground" />
        <Input
          placeholder="Search nodes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-8 pr-7"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute top-1.5 right-4 rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <XIcon className="size-3.5" />
          </button>
        )}
      </div>

      {/* Category chips */}
      <div className="flex shrink-0 gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CATEGORIES.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setCategory(value)}
            className={cn(
              "shrink-0 rounded-full border px-2 py-0.5 text-[11px] transition-colors",
              category === value
                ? "border-primary/40 bg-primary/10 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {value}
          </button>
        ))}
      </div>

      {/* The only scrolling region: it fills the space between the search box and the window bottom. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {grouped.map(({ group, items }) => {
          // Searching always expands matching sections.
          const isCollapsed = !normalized && collapsed[group];
          return (
            <section key={group}>
              <button
                type="button"
                onClick={() =>
                  setCollapsed((c) => ({ ...c, [group]: !c[group] }))
                }
                className="sticky top-0 z-10 flex w-full items-center gap-1.5 border-b bg-background px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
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
                items.map((spec) => (
                  <PaletteItem key={spec.type} spec={spec} onAdd={handleAdd} />
                ))}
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
