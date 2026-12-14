"use client";

import type { NodeProps } from "@xyflow/react";
import { useSetAtom } from "jotai";
import { PlusIcon } from "lucide-react";
import { memo } from "react";
import { PlaceholderNode } from "@/components/react-flow/placeholder-node";
import { WorkflowNode } from "@/features/nodes/components/workflow-node";
import { paletteOpenAtom } from "../store/atoms";

/** Empty-workflow placeholder: points the user at the trigger palette. */
export const InitialNode = memo((props: NodeProps) => {
  const setPaletteOpen = useSetAtom(paletteOpenAtom);

  return (
    <WorkflowNode
      showToolbar={false}
      name="Add a trigger"
      description="Pick one from the Nodes panel"
    >
      <PlaceholderNode {...props} onClick={() => setPaletteOpen(true)}>
        <div className="flex cursor-pointer items-center justify-center">
          <PlusIcon className="size-4" />
        </div>
      </PlaceholderNode>
    </WorkflowNode>
  );
});

InitialNode.displayName = "InitialNode";
