"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  VARIABLE_DRAG_MIME,
  variableToken,
} from "../lib/variable-dnd";

const isContainer = (
  value: unknown,
): value is Record<string, unknown> | unknown[] =>
  typeof value === "object" && value !== null;

const preview = (value: unknown) => {
  if (value === null) return "null";
  if (typeof value === "string")
    return `"${value.length > 40 ? `${value.slice(0, 40)}…` : value}"`;
  if (Array.isArray(value)) return `[${value.length}]`;
  if (typeof value === "object")
    return `{${Object.keys(value as object).length}}`;
  return String(value);
};

const Node = ({
  label,
  value,
  path,
  depth,
  onPick,
}: {
  label: string;
  value: unknown;
  path: string;
  depth: number;
  onPick?: (path: string) => void;
}) => {
  const [open, setOpen] = useState(depth < 1);
  const expandable = isContainer(value) && Object.keys(value).length > 0;
  const entries = expandable ? Object.entries(value as object) : [];

  return (
    <div>
      <div
        className="group flex items-center gap-1 rounded px-1 py-0.5 text-xs hover:bg-accent"
        style={{ paddingLeft: depth * 12 + 4 }}
      >
        {expandable ? (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label="Toggle"
          >
            <ChevronRightIcon
              className={cn("size-3 transition-transform", open && "rotate-90")}
            />
          </button>
        ) : (
          <span className="size-3" />
        )}
        <button
          type="button"
          disabled={!onPick}
          draggable={!!onPick}
          onDragStart={(event) => {
            if (!onPick) return;
            event.dataTransfer.setData(VARIABLE_DRAG_MIME, path);
            event.dataTransfer.setData("text/plain", variableToken(path));
            event.dataTransfer.effectAllowed = "copy";
          }}
          onClick={() => onPick?.(path)}
          title={
            onPick
              ? `Click to insert {{${path}}}, or drag onto a field`
              : undefined
          }
          className="flex min-w-0 flex-1 cursor-grab items-center gap-2 text-left active:cursor-grabbing"
        >
          <span className="font-mono font-medium">{label}</span>
          <span className="truncate font-mono text-muted-foreground">
            {preview(value)}
          </span>
        </button>
      </div>
      {open &&
        entries.map(([key, child]) => (
          <Node
            key={key}
            label={key}
            value={child}
            path={
              /^[A-Za-z_$][\w$]*$/.test(key)
                ? `${path}.${key}`
                : `${path}.[${key}]`
            }
            depth={depth + 1}
            onPick={onPick}
          />
        ))}
    </div>
  );
};

/** Collapsible JSON explorer. With `onPick`, clicking/dragging a row inserts its template path. */
export const JsonTree = ({
  data,
  onPick,
}: {
  data: Record<string, unknown>;
  onPick?: (path: string) => void;
}) => {
  const entries = Object.entries(data);
  if (!entries.length) return null;
  return (
    <div>
      {entries.map(([key, value]) => (
        <Node
          key={key}
          label={key}
          value={value}
          path={key}
          depth={0}
          onPick={onPick}
        />
      ))}
    </div>
  );
};
