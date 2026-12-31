import type { ReactFlowInstance } from "@xyflow/react";
import { atom } from "jotai";

export const editorAtom = atom<ReactFlowInstance | null>(null);

/** Serialised canvas as currently shown, and as last saved. They differ ⇒ unsaved changes. */
export const currentSnapshotAtom = atom("");
export const savedSnapshotAtom = atom("");
export const editorDirtyAtom = atom(
  (get) => get(currentSnapshotAtom) !== get(savedSnapshotAtom),
);

/**
 * Incremented when the AI assistant (or another remote writer) updates the
 * workflow in the database. The editor listens and force-loads server nodes
 * so local dirty state cannot hide an applied build.
 */
export const canvasRemoteSyncAtom = atom(0);

/** Whether the docked node palette is expanded. */
export const paletteOpenAtom = atom(true);

/** Whether the Ctrl/⌘+K "add node" command palette is open. */
export const commandPaletteOpenAtom = atom(false);
