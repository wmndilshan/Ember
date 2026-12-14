"use client";

import { BotIcon, Loader2Icon, RotateCcwIcon, SendIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
};

interface Props {
  welcomeMessage?: string;
  suggestions?: string[];
  placeholder?: string;
  /** Resolves with the assistant's reply, or rejects with a readable message. */
  onSend: (text: string) => Promise<string>;
  onNewChat?: () => void;
  footer?: React.ReactNode;
  className?: string;
}

/** Presentational chat: message list, suggestions, composer. Used by the editor panel and the public page. */
export const ChatWindow = ({
  welcomeMessage,
  suggestions = [],
  placeholder = "Type a message…",
  onSend,
  onNewChat,
  footer,
  className,
}: Props) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the conversation changes
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || pending) return;
    setDraft("");
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text }]);
    setPending(true);
    try {
      const reply = await onSend(text);
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role: "assistant", text: reply },
      ]);
    } catch (error) {
      setMessages((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          role: "error",
          text:
            error instanceof Error ? error.message : "Something went wrong.",
        },
      ]);
    } finally {
      setPending(false);
    }
  };

  const reset = () => {
    setMessages([]);
    setDraft("");
    onNewChat?.();
  };

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {welcomeMessage && messages.length === 0 && (
          <Bubble speaker="assistant" text={welcomeMessage} />
        )}
        {messages.length === 0 && suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 pl-9">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                className="rounded-full border bg-background px-3 py-1.5 text-left text-xs hover:bg-accent"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        {messages.map((message) => (
          <Bubble key={message.id} speaker={message.role} text={message.text} />
        ))}
        {pending && (
          <div
            className="flex items-center gap-2 pl-9 text-xs text-muted-foreground"
            aria-live="polite"
          >
            <Loader2Icon className="size-3.5 animate-spin" /> Thinking…
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form
        className="space-y-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <Textarea
          value={draft}
          rows={2}
          placeholder={placeholder}
          disabled={pending}
          className="max-h-40 min-h-14 resize-none"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        <div className="flex items-center justify-between gap-2">
          {onNewChat ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={reset}
              disabled={pending || messages.length === 0}
            >
              <RotateCcwIcon className="size-4" /> New chat
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" size="sm" disabled={pending || !draft.trim()}>
            <SendIcon className="size-4" /> Send
          </Button>
        </div>
        {footer}
      </form>
    </div>
  );
};

const Bubble = ({
  speaker,
  text,
}: {
  speaker: ChatMessage["role"];
  text: string;
}) => {
  const isUser = speaker === "user";
  return (
    <div className={cn("flex gap-2", isUser && "flex-row-reverse")}>
      {!isUser && (
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full",
            speaker === "error"
              ? "bg-destructive/15 text-destructive"
              : "bg-primary/15 text-primary",
          )}
        >
          <BotIcon className="size-4" />
        </span>
      )}
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm",
          isUser && "rounded-br-sm bg-primary text-primary-foreground",
          speaker === "assistant" && "rounded-bl-sm bg-muted",
          speaker === "error" &&
            "rounded-bl-sm border border-destructive/40 bg-destructive/10 text-destructive",
        )}
      >
        {text}
      </div>
    </div>
  );
};
