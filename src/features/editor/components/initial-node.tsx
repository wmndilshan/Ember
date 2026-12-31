"use client";

import type { NodeProps } from "@xyflow/react";
import { useSetAtom } from "jotai";
import { PlusIcon } from "lucide-react";
import { memo } from "react";
import { PlaceholderNode } from "@/components/react-flow/placeholder-node";
import { paletteOpenAtom } from "../store/atoms";

/** Empty-workflow placeholder: points the user at the trigger palette. */
export const InitialNode = memo((props: NodeProps) => {
  const setPaletteOpen = useSetAtom(paletteOpenAtom);

  return (
    <PlaceholderNode
      {...props}
      onClick={() => setPaletteOpen(true)}
      className="flex cursor-pointer flex-col items-center justify-center gap-2 border-dashed border-gray-400 bg-card p-6 text-gray-400 shadow-none hover:border-gray-500 hover:bg-gray-50 dark:hover:bg-gray-900"
    >
      <span className="flex size-8 items-center justify-center rounded-full border bg-background">
        <PlusIcon className="size-4" />
      </span>
      <span className="text-xs font-medium">Add a trigger</span>
      <span className="text-[11px] text-muted-foreground">
        Pick one from the Nodes panel
      </span>
    </PlaceholderNode>
  );
});

InitialNode.displayName = "InitialNode";
