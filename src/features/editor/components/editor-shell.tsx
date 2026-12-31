"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { useAtom, useAtomValue } from "jotai";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChatPanel } from "@/features/chat/components/chat-panel";
import { RunProvider, useRun } from "@/features/nodes/components/run-state";
import { useEditorActions } from "../hooks/use-editor-actions";
import { commandPaletteOpenAtom, editorDirtyAtom } from "../store/atoms";
import { Editor } from "./editor";
import { EditorHeader, type EditorTab } from "./editor-header";
import { NodeCommandPalette } from "./node-command-palette";
import { NodePalette } from "./node-palette";
import { WorkflowExecutionsPanel } from "./workflow-executions-panel";

const UNSAVED_MESSAGE =
  "You have unsaved changes. Leave this page and discard them?";

/** Warn on tab close/refresh and block in-app navigations while the canvas is dirty. */
const DirtyLeaveGuard = () => {
  // Subscribe only to the boolean dirty flag (debounced upstream in Editor).
  const dirty = useAtomValue(editorDirtyAtom);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };

    const onDocumentClick = (event: MouseEvent) => {
      if (!dirtyRef.current) return;
      if (event.defaultPrevented) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      try {
        const url = new URL(anchor.href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (
          url.pathname === window.location.pathname &&
          url.search === window.location.search
        ) {
          return;
        }
      } catch {
        return;
      }

      if (!window.confirm(UNSAVED_MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, []);

  return null;
};

/** Announces when a followed run finishes. */
const RunToasts = () => {
  const { execution } = useRun();
  const [announced, setAnnounced] = useState<string | null>(null);

  useEffect(() => {
    if (
      !execution ||
      execution.status === "RUNNING" ||
      announced === execution.id
    )
      return;
    // Only announce runs we watched start (not the stale latest run on page load).
    if (announced !== null) {
      if (execution.status === "SUCCESS") toast.success("Workflow finished");
      else toast.error(execution.error ?? "Workflow failed");
    }
    setAnnounced(execution.id);
  }, [execution, announced]);

  return null;
};

const ShortcutHandler = ({ workflowId }: { workflowId: string }) => {
  const { save } = useEditorActions(workflowId);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [save]);

  return null;
};

export const EditorShell = ({ workflowId }: { workflowId: string }) => {
  const [tab, setTab] = useState<EditorTab>("editor");
  const [commandOpen, setCommandOpen] = useAtom(commandPaletteOpenAtom);
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt") ?? undefined;
  const [chatOpen, setChatOpen] = useState(Boolean(initialPrompt));

  // Ctrl/⌘+K opens the node command palette from anywhere in the editor.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setCommandOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setCommandOpen]);

  return (
    <ReactFlowProvider>
      <RunProvider workflowId={workflowId}>
        <RunToasts />
        <DirtyLeaveGuard />
        <ShortcutHandler workflowId={workflowId} />
        <NodeCommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
        {/* Exactly the window height: the page never scrolls, only the palette and canvas manage their own space. */}
        <div className="flex h-svh min-h-0 w-full flex-col overflow-hidden">
          <EditorHeader
            workflowId={workflowId}
            tab={tab}
            onTabChange={setTab}
            chatOpen={chatOpen}
            onToggleChat={() => setChatOpen((open) => !open)}
          />
          <div className="flex min-h-0 flex-1">
            {/* Keep the editor mounted so unsaved canvas state survives switching tabs. */}
            <div
              className={
                tab === "editor" ? "flex min-h-0 min-w-0 flex-1" : "hidden"
              }
            >
              <NodePalette />
              <div className="relative min-w-0 flex-1">
                <Editor workflowId={workflowId} />
              </div>
              {chatOpen && (
                <ChatPanel
                  workflowId={workflowId}
                  initialPrompt={initialPrompt}
                  onClose={() => setChatOpen(false)}
                />
              )}
            </div>
            {tab === "executions" && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <WorkflowExecutionsPanel workflowId={workflowId} />
              </div>
            )}
          </div>
        </div>
      </RunProvider>
    </ReactFlowProvider>
  );
};
