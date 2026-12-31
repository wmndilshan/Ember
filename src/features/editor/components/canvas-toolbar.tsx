"use client";

import { useReactFlow, useStore } from "@xyflow/react";
import { useSetAtom } from "jotai";
import { MaximizeIcon, PlusIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { commandPaletteOpenAtom } from "../store/atoms";

/** Floating canvas controls: add node, zoom, fit view. */
export const CanvasToolbar = () => {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const zoom = useStore((state) => state.transform[2]);
  const setCommandOpen = useSetAtom(commandPaletteOpenAtom);

  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-card/95 p-1 shadow-md backdrop-blur">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="pointer-events-auto size-8"
            onClick={() => setCommandOpen(true)}
            aria-label="Add node (Ctrl/⌘+K)"
          >
            <PlusIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Add node · Ctrl/⌘ K</TooltipContent>
      </Tooltip>

      <div className="mx-0.5 h-5 w-px bg-border" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="pointer-events-auto size-8"
            onClick={() => zoomOut()}
            aria-label="Zoom out"
          >
            <ZoomOutIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Zoom out</TooltipContent>
      </Tooltip>

      <Button
        variant="ghost"
        className="pointer-events-auto h-8 min-w-12 px-1.5 font-mono text-xs tabular-nums"
        onClick={() => fitView({ padding: 0.2, maxZoom: 1 })}
        aria-label="Fit view"
      >
        {zoomPercent}%
      </Button>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="pointer-events-auto size-8"
            onClick={() => zoomIn()}
            aria-label="Zoom in"
          >
            <ZoomInIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Zoom in</TooltipContent>
      </Tooltip>

      <div className="mx-0.5 h-5 w-px bg-border" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="pointer-events-auto size-8"
            onClick={() => fitView({ padding: 0.2, maxZoom: 1 })}
            aria-label="Fit view"
          >
            <MaximizeIcon className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Fit view</TooltipContent>
      </Tooltip>
    </div>
  );
};
