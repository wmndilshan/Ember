"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom, useStore } from "jotai";
import {
  BotIcon,
  HistoryIcon,
  Loader2Icon,
  MessagesSquareIcon,
  PlusIcon,
  SendIcon,
  Settings2Icon,
  SparklesIcon,
  SquareIcon,
  Trash2Icon,
  UserIcon,
  Wand2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useEditorActions } from "@/features/editor/hooks/use-editor-actions";
import {
  canvasRemoteSyncAtom,
  editorDirtyAtom,
} from "@/features/editor/store/atoms";
import { ChatMarkdown } from "./chat-markdown";
import { HitlApprovalCard } from "./hitl-approval-card";
import {
  getStoredActiveProvider,
  ProviderSettingsDialog,
} from "./provider-settings-dialog";
import type {
  WorkflowChatMessage,
  WorkflowChatThread,
  WorkflowHitlAction,
} from "../types";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { ChatWindow } from "./chat-window";

const newSession = () => `editor-${crypto.randomUUID().slice(0, 12)}`;

const BUILDER_SUGGESTIONS = [
  {
    title: "Webhook to Slack",
    prompt:
      "Create a workflow with a Webhook trigger, summarize the payload with Gemini, and send the summary to Slack.",
  },
  {
    title: "Daily email alert",
    prompt:
      "Create a daily schedule that fetches data from an API and emails me if something needs attention.",
  },
  {
    title: "AI agent with tools",
    prompt:
      "Build an AI agent with a chat model, conversation memory, an HTTP tool, and a calculator tool.",
  },
  {
    title: "Form to Discord",
    prompt:
      "Connect a Google Form trigger to an IF condition, then notify Discord when the condition matches.",
  },
];

export const ChatPanel = ({
  workflowId,
  initialPrompt,
  onClose,
}: {
  workflowId: string;
  initialPrompt?: string;
  onClose: () => void;
}) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const store = useStore();
  const bumpCanvasSync = useSetAtom(canvasRemoteSyncAtom);

  // Workflow Chat-trigger config (if workflow has a Chat trigger node)
  const { data: triggerConfig } = useQuery(
    trpc.chat.config.queryOptions({ workflowId }),
  );
  const sendTriggerChat = useMutation(trpc.chat.send.mutationOptions());
  const { save } = useEditorActions(workflowId);

  // Mode: "builder" (AI Workflow Architect) or "test-run" (Test workflow's own Chat trigger)
  const [mode, setMode] = useState<"builder" | "test-run">("builder");

  // State for Test Workflow Run
  const [session, setSession] = useState(newSession);
  const [lastExecution, setLastExecution] = useState<string | null>(null);
  const windowKey = useRef(0);

  // State for AI Workflow Builder
  const [threadId, setThreadId] = useState<string>(
    () => `thread_${crypto.randomUUID().slice(0, 10)}`,
  );
  const [threads, setThreads] = useState<WorkflowChatThread[]>([]);
  const [messages, setMessages] = useState<WorkflowChatMessage[]>([]);
  const [input, setInput] = useState(initialPrompt ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [providerSettingsOpen, setProviderSettingsOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingStreamText = useRef("");

  // Auto-scroll builder messages
  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingText, scrollToBottom]);

  // Load saved builder threads from local storage folder
  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/workflow-builder/threads?workflowId=${encodeURIComponent(workflowId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setThreads(data.threads || []);
      }
    } catch {
      // Ignore
    }
  }, [workflowId]);

  // Load history for active thread from local storage folder
  const loadHistory = useCallback(
    async (tid: string) => {
      try {
        const res = await fetch(
          `/api/workflow-builder/threads?workflowId=${encodeURIComponent(workflowId)}&threadId=${encodeURIComponent(tid)}`,
        );
        if (res.ok) {
          const data = await res.json();
          setMessages(data.messages || []);
        }
      } catch {
        // Ignore
      }
    },
    [workflowId],
  );

  useEffect(() => {
    if (mode === "builder") {
      void loadThreads();
      void loadHistory(threadId);
    }
  }, [mode, threadId, loadThreads, loadHistory]);

  const handleStartNewChat = () => {
    const newId = `thread_${crypto.randomUUID().slice(0, 10)}`;
    setThreadId(newId);
    setMessages([]);
    setStreamingText("");
  };

  const handleDeleteThread = async (tid: string) => {
    try {
      await fetch(
        `/api/workflow-builder/threads?workflowId=${encodeURIComponent(workflowId)}&threadId=${encodeURIComponent(tid)}`,
        { method: "DELETE" },
      );
      void loadThreads();
      if (tid === threadId) {
        handleStartNewChat();
      }
    } catch {
      toast.error("Failed to delete thread");
    }
  };

  // Send request to AI Workflow Builder (LangGraph + Tools + HITL)
  const sendBuilderRequest = async (payload: {
    message?: string;
    resumeDecision?: unknown;
    hitlMessageId?: string;
  }) => {
    setIsLoading(true);
    setStreamingText("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Optimistically record user message
    if (payload.message) {
      const userMsg: WorkflowChatMessage = {
        id: crypto.randomUUID(),
        workflowId,
        threadId,
        role: "user",
        content: payload.message,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
    }

    try {
      const providerConfig = getStoredActiveProvider() ?? undefined;
      const res = await fetch("/api/workflow-builder/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId,
          threadId,
          providerConfig,
          ...payload,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentReply = "";
      let canvasSyncPending = false;

      const flushStreamText = () => {
        streamFlushTimer.current = null;
        setStreamingText(pendingStreamText.current);
      };

      const scheduleStreamText = (text: string) => {
        pendingStreamText.current = text;
        if (streamFlushTimer.current) return;
        // Throttle React work — markdown/layout must not run per token.
        streamFlushTimer.current = setTimeout(flushStreamText, 80);
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const block of lines) {
          const trimmed = block.trim();
          if (!trimmed) continue;

          let event = "message";
          let dataStr = "";

          for (const line of trimmed.split("\n")) {
            if (line.startsWith("event: ")) event = line.slice(7).trim();
            else if (line.startsWith("data: ")) dataStr = line.slice(6).trim();
          }

          if (!dataStr) continue;

          try {
            const data = JSON.parse(dataStr);

            if (event === "token" && data.content) {
              currentReply += data.content;
              scheduleStreamText(currentReply);
            } else if (event === "workflow_updated") {
              canvasSyncPending = true;
            } else if (event === "interrupt") {
              const hitlMsg: WorkflowChatMessage = {
                id: data.messageId,
                workflowId,
                threadId,
                role: "assistant",
                content:
                  "Please confirm this change before it is applied to your canvas.",
                createdAt: new Date().toISOString(),
                hitl: {
                  status: true,
                  resolved: false,
                  action: data.action,
                },
              };
              setMessages((prev) => [...prev, hitlMsg]);
              setStreamingText("");
              currentReply = "";
            } else if (event === "done") {
              if (streamFlushTimer.current) {
                clearTimeout(streamFlushTimer.current);
                streamFlushTimer.current = null;
              }
              if (currentReply) {
                const aiMsg: WorkflowChatMessage = {
                  id: crypto.randomUUID(),
                  workflowId,
                  threadId,
                  role: "assistant",
                  content: currentReply,
                  createdAt: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, aiMsg]);
              }
              setStreamingText("");
              void loadThreads();
            } else if (event === "error") {
              toast.error(data.error || "An error occurred");
            }
          } catch {
            // Ignore partial parse
          }
        }
      }

      if (canvasSyncPending) {
        await queryClient.invalidateQueries(
          trpc.workflows.getOne.queryFilter(),
        );
        await queryClient.refetchQueries(
          trpc.workflows.getOne.queryFilter({ id: workflowId }),
        );
        bumpCanvasSync((n) => n + 1);
        toast.success("Canvas updated", {
          description: "Your workflow is on the editor.",
        });
      }
    } catch (err: unknown) {
      if ((err as Error).name !== "AbortError") {
        toast.error((err as Error).message || "Chat failed");
      }
    } finally {
      if (streamFlushTimer.current) {
        clearTimeout(streamFlushTimer.current);
        streamFlushTimer.current = null;
      }
      setIsLoading(false);
      setStreamingText("");
      abortControllerRef.current = null;
    }
  };

  const handleSendBuilder = (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || isLoading) return;
    setInput("");
    void sendBuilderRequest({ message: text });
  };

  const handleStopBuilder = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsLoading(false);
    setStreamingText("");
  };

  // Opened from a quick-start prompt — send it once.
  const initialSent = useRef(false);
  useEffect(() => {
    if (!initialPrompt?.trim() || initialSent.current) return;
    initialSent.current = true;
    handleSendBuilder(initialPrompt);
    // biome-ignore lint/correctness/useExhaustiveDependencies: one-shot on open
  }, []);

  const handleApprove = (action: WorkflowHitlAction) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.hitl?.action?.id === action.id
          ? {
              ...m,
              hitl: {
                ...m.hitl!,
                status: false,
                resolved: true,
                decision: "approved",
              },
            }
          : m,
      ),
    );

    void sendBuilderRequest({
      resumeDecision: { decisions: [{ type: "approve" }] },
      hitlMessageId: action.id,
    });
  };

  const handleReject = (action: WorkflowHitlAction) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.hitl?.action?.id === action.id
          ? {
              ...m,
              hitl: {
                ...m.hitl!,
                status: false,
                resolved: true,
                decision: "rejected",
              },
            }
          : m,
      ),
    );

    void sendBuilderRequest({
      resumeDecision: { decisions: [{ type: "reject" }] },
      hitlMessageId: action.id,
    });
  };

  // Test-run handler for Chat trigger
  const onSendTrigger = useCallback(
    async (text: string) => {
      // Read dirty on demand — avoid re-rendering this heavy panel on every drag.
      if (store.get(editorDirtyAtom) && !(await save({ quiet: true })))
        throw new Error("Save the workflow before chatting.");
      const result = await sendTriggerChat.mutateAsync({
        workflowId,
        sessionId: session,
        message: text,
      });
      if (result.executionId) setLastExecution(result.executionId);
      if (!result.ok) throw new Error(result.error);
      return result.reply;
    },
    [store, save, sendTriggerChat, workflowId, session],
  );

  return (
    <aside
      className="flex h-full min-h-0 w-[420px] shrink-0 flex-col border-l border-border bg-background shadow-xl"
      aria-label="AI Assistant"
    >
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {mode === "builder" ? (
              <SparklesIcon className="size-4" />
            ) : (
              <MessagesSquareIcon className="size-4" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              {mode === "builder" ? "Ember Assistant" : "Test chat"}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {mode === "builder"
                ? "Design and apply workflows to the canvas"
                : "Chat with this workflow’s trigger"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {mode === "builder" && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setProviderSettingsOpen(true)}
                title="AI provider settings"
                aria-label="AI provider settings"
              >
                <Settings2Icon className="size-4" />
              </Button>

              {/* History Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    title="Chat History"
                  >
                    <HistoryIcon className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                    Recent conversations
                  </div>
                  {threads.length === 0 ? (
                    <div className="p-2 text-xs text-muted-foreground">
                      No conversations yet
                    </div>
                  ) : (
                    threads.map((t) => (
                      <div
                        key={t.id}
                        className={cn(
                          "flex items-center justify-between px-2 py-1.5 text-xs rounded-sm group hover:bg-accent",
                          t.id === threadId && "bg-accent font-medium",
                        )}
                      >
                        <button
                          type="button"
                          className="flex-1 text-left truncate mr-2"
                          onClick={() => setThreadId(t.id)}
                        >
                          {t.title}
                        </button>
                        <button
                          type="button"
                          className="opacity-0 group-hover:opacity-100 hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteThread(t.id);
                          }}
                        >
                          <Trash2Icon className="size-3" />
                        </button>
                      </div>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* New Chat Button */}
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={handleStartNewChat}
                title="New Chat"
              >
                <PlusIcon className="size-4" />
              </Button>
            </>
          )}

          {/* Close Panel Button */}
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={onClose}
            aria-label="Close chat"
          >
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      {/* Mode Switcher (only shown if workflow has a Chat Trigger node) */}
      {triggerConfig !== null && (
        <div className="flex border-b bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setMode("builder")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded py-1 text-xs font-medium transition-colors",
              mode === "builder"
                ? "bg-background shadow-xs text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Wand2Icon className="size-3.5 text-primary" />
            Build
          </button>
          <button
            type="button"
            onClick={() => setMode("test-run")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded py-1 text-xs font-medium transition-colors",
              mode === "test-run"
                ? "bg-background shadow-xs text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <MessagesSquareIcon className="size-3.5" />
            Test
          </button>
        </div>
      )}

      {/* Body Area */}
      {mode === "test-run" ? (
        <ChatWindow
          key={windowKey.current}
          welcomeMessage={triggerConfig?.welcomeMessage}
          suggestions={triggerConfig?.suggestions}
          onSend={onSendTrigger}
          onNewChat={() => {
            windowKey.current += 1;
            setSession(newSession());
            setLastExecution(null);
          }}
          footer={
            <p className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Session {session.slice(-8)}</span>
              {lastExecution && (
                <Link
                  href={`/executions/${lastExecution}`}
                  target="_blank"
                  className="underline"
                >
                  View last run
                </Link>
              )}
            </p>
          }
        />
      ) : (
        /* AI Workflow Builder Mode */
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Messages Scroll Area */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 text-sm"
          >
            {messages.length === 0 && !streamingText && (
              <div className="space-y-5 pt-1">
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-foreground">
                    What should we automate?
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Describe the trigger, steps, and outcome. I’ll build it on
                    the canvas and keep you updated as changes are applied.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Suggestions
                  </span>
                  <div className="grid gap-1.5">
                    {BUILDER_SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion.title}
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleSendBuilder(suggestion.prompt)}
                        className="group w-full rounded-lg border border-border/70 bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 disabled:opacity-60"
                      >
                        <span className="block text-xs font-medium text-foreground">
                          {suggestion.title}
                        </span>
                        <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                          {suggestion.prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role !== "user" && (
                  <div className="flex size-6 shrink-0 select-none items-center justify-center rounded-full bg-primary/10 text-primary">
                    <BotIcon className="size-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border/50 bg-muted/50 text-foreground"
                  }`}
                >
                  {m.role === "user" ? (
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </div>
                  ) : (
                    <ChatMarkdown content={m.content} />
                  )}

                  {m.hitl?.action && (
                    <HitlApprovalCard
                      action={m.hitl.action}
                      resolved={m.hitl.resolved}
                      decision={m.hitl.decision}
                      isPending={isLoading}
                      onApprove={handleApprove}
                      onReject={handleReject}
                    />
                  )}
                </div>

                {m.role === "user" && (
                  <div className="flex size-6 shrink-0 select-none items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                    <UserIcon className="size-3.5" />
                  </div>
                )}
              </div>
            ))}

            {streamingText && (
              <div className="flex gap-2.5 justify-start">
                <div className="flex size-6 shrink-0 select-none items-center justify-center rounded-full bg-primary/10 text-primary">
                  <BotIcon className="size-3.5" />
                </div>
                <div className="max-w-[88%] rounded-xl border border-border/50 bg-muted/50 px-3.5 py-2.5 text-xs">
                  {/* Plain text while streaming — Markdown only on finished messages. */}
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {streamingText}
                  </div>
                </div>
              </div>
            )}

            {isLoading && !streamingText && (
              <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                <Loader2Icon className="size-3.5 animate-spin text-primary" />
                Building your workflow…
              </div>
            )}
          </div>

          <div className="border-t bg-card p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendBuilder();
              }}
              className="relative flex flex-col gap-2"
            >
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendBuilder();
                  }
                }}
                placeholder="Describe a workflow to create or improve…"
                rows={2}
                className="min-h-[64px] resize-none text-xs"
                disabled={isLoading}
              />
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">
                  Enter to send · Shift+Enter for a new line
                </span>
                {isLoading ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    className="size-7"
                    onClick={handleStopBuilder}
                    title="Stop generating"
                    aria-label="Stop generating"
                  >
                    <SquareIcon className="size-3 fill-current" />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="icon"
                    className="size-7"
                    disabled={!input.trim()}
                  >
                    <SendIcon className="size-3.5" />
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      <ProviderSettingsDialog
        open={providerSettingsOpen}
        onOpenChange={setProviderSettingsOpen}
      />
    </aside>
  );
};
