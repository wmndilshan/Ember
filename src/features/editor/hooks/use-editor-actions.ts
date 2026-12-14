"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { useCallback } from "react";
import { toast } from "sonner";
import { useRun } from "@/features/nodes/components/run-state";
import {
  useExecuteWorkflow,
  useUpdateWorkflow,
} from "@/features/workflows/hooks/use-workflows";
import { snapshotCanvas } from "../lib/snapshot";
import {
  currentSnapshotAtom,
  editorAtom,
  savedSnapshotAtom,
} from "../store/atoms";

/** Save and "Test workflow" for the canvas currently on screen. */
export const useEditorActions = (workflowId: string) => {
  const editor = useAtomValue(editorAtom);
  const setSaved = useSetAtom(savedSnapshotAtom);
  const setCurrent = useSetAtom(currentSnapshotAtom);
  const updateWorkflow = useUpdateWorkflow();
  const executeWorkflow = useExecuteWorkflow();
  const { follow } = useRun();

  const save = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      if (!editor) return false;
      const nodes = editor.getNodes();
      const edges = editor.getEdges();
      try {
        await updateWorkflow.mutateAsync({
          id: workflowId,
          nodes,
          edges,
          quiet,
        });
        const snap = snapshotCanvas(nodes, edges);
        // Flush both sides so debounced drag snapshots cannot leave dirty=true.
        setSaved(snap);
        setCurrent(snap);
        return true;
      } catch {
        return false;
      }
    },
    [editor, updateWorkflow, workflowId, setSaved, setCurrent],
  );

  /** Saves the canvas first so the run always reflects what you see. */
  const test = useCallback(async () => {
    if (!(await save({ quiet: true }))) return;
    try {
      const { executionId } = await executeWorkflow.mutateAsync({
        id: workflowId,
      });
      follow(executionId);
    } catch {
      /* surfaced by the mutation's onError toast */
    }
  }, [save, executeWorkflow, workflowId, follow]);

  return {
    save,
    test,
    isSaving: updateWorkflow.isPending,
    isStarting: executeWorkflow.isPending,
  };
};

export const notifyRunResult = (status: string, error?: string | null) => {
  if (status === "SUCCESS") toast.success("Workflow finished");
  if (status === "FAILED") toast.error(error ?? "Workflow failed");
};
