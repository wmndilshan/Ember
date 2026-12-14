"use client";

import { useAtomValue } from "jotai";
import {
  FlaskConicalIcon,
  Loader2Icon,
  SaveIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { useRun } from "@/features/nodes/components/run-state";
import {
  useSetWorkflowActive,
  useSuspenseWorkflow,
  useUpdateWorkflowName,
} from "@/features/workflows/hooks/use-workflows";
import { cn } from "@/lib/utils";
import { useEditorActions } from "../hooks/use-editor-actions";
import { editorDirtyAtom } from "../store/atoms";

export const ActiveToggle = ({ workflowId }: { workflowId: string }) => {
  const { data: workflow } = useSuspenseWorkflow(workflowId);
  const setActive = useSetWorkflowActive();

  return (
    <div
      className="flex items-center gap-2"
      title="Schedule triggers only run while the workflow is active"
    >
      <Switch
        id="workflow-active"
        checked={workflow.active}
        disabled={setActive.isPending}
        onCheckedChange={(active) =>
          setActive.mutate({ id: workflowId, active })
        }
      />
      <Label htmlFor="workflow-active" className="text-sm">
        Active
      </Label>
    </div>
  );
};

export const EditorSaveButton = ({ workflowId }: { workflowId: string }) => {
  const dirty = useAtomValue(editorDirtyAtom);
  const { save, isSaving } = useEditorActions(workflowId);

  return (
    <Button
      size="sm"
      variant={dirty ? "default" : "outline"}
      onClick={() => save()}
      disabled={isSaving || !dirty}
      title="Save (⌘/Ctrl+S)"
    >
      {isSaving ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <SaveIcon className="size-4" />
      )}
      {dirty ? "Save" : "Saved"}
    </Button>
  );
};

export const ChatToggleButton = ({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) => (
  <Button
    size="sm"
    variant={open ? "secondary" : "outline"}
    onClick={onToggle}
    aria-pressed={open}
    className={cn(
      "gap-1.5 transition-all",
      open && "border-primary/40 bg-primary/10 text-primary font-medium",
    )}
  >
    <SparklesIcon className="size-3.5 text-primary" />
    Ember AI
  </Button>
);

export const TestWorkflowButton = ({ workflowId }: { workflowId: string }) => {
  const { test, isSaving, isStarting } = useEditorActions(workflowId);
  const { isRunning } = useRun();
  const busy = isSaving || isStarting || isRunning;

  return (
    <Button
      size="sm"
      onClick={test}
      disabled={busy}
      title="Test workflow (⌘/Ctrl+Enter)"
    >
      {busy ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <FlaskConicalIcon className="size-4" />
      )}
      {isRunning ? "Running…" : "Test"}
    </Button>
  );
};

export const EditorNameInput = ({ workflowId }: { workflowId: string }) => {
  const { data: workflow } = useSuspenseWorkflow(workflowId);
  const updateWorkflow = useUpdateWorkflowName();

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(workflow.name);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (workflow.name) {
      setName(workflow.name);
    }
  }, [workflow.name]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = async () => {
    if (name === workflow.name) {
      setIsEditing(false);
      return;
    }

    try {
      await updateWorkflow.mutateAsync({
        id: workflowId,
        name,
      });
    } catch {
      setName(workflow.name);
    } finally {
      setIsEditing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSave();
    } else if (e.key === "Escape") {
      setName(workflow.name);
      setIsEditing(false);
    }
  };

  if (isEditing) {
    return (
      <Input
        disabled={updateWorkflow.isPending}
        ref={inputRef}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={handleSave}
        onKeyDown={handleKeyDown}
        className="h-7 w-auto min-w-[100px] px-2"
      />
    );
  }

  return (
    <BreadcrumbItem
      onClick={() => setIsEditing(true)}
      className="cursor-pointer hover:text-foreground transition-colors"
    >
      {workflow.name}
    </BreadcrumbItem>
  );
};

export const EditorBreadcrumbs = ({ workflowId }: { workflowId: string }) => {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link prefetch href="/workflows">
              Workflows
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <EditorNameInput workflowId={workflowId} />
      </BreadcrumbList>
    </Breadcrumb>
  );
};

export type EditorTab = "editor" | "executions";

const EditorHotkeys = ({ workflowId }: { workflowId: string }) => {
  const { save, test } = useEditorActions(workflowId);
  const dirty = useAtomValue(editorDirtyAtom);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");

      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty) void save();
        return;
      }

      if (event.key.toLowerCase() === "enter" && !typing) {
        event.preventDefault();
        void test();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, save, test]);

  return null;
};

export const EditorHeader = ({
  workflowId,
  tab,
  onTabChange,
  chatOpen,
  onToggleChat,
}: {
  workflowId: string;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  chatOpen: boolean;
  onToggleChat: () => void;
}) => {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur-md">
      <EditorHotkeys workflowId={workflowId} />
      <SidebarTrigger className="-ml-1" />
      <div className="flex w-full flex-row items-center justify-between gap-x-3">
        <EditorBreadcrumbs workflowId={workflowId} />
        <div className="flex rounded-lg border bg-muted/40 p-0.5 text-sm">
          {(["editor", "executions"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onTabChange(value)}
              className={cn(
                "rounded-md px-3 py-1 capitalize transition-colors",
                tab === value
                  ? "bg-background font-medium shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <ActiveToggle workflowId={workflowId} />
          <ChatToggleButton open={chatOpen} onToggle={onToggleChat} />
          <EditorSaveButton workflowId={workflowId} />
          <TestWorkflowButton workflowId={workflowId} />
        </div>
      </div>
    </header>
  );
};
