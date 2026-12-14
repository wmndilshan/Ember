"use client";

import { LockIcon, MessagesSquareIcon } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ChatWindow } from "./chat-window";

type Config = {
  welcomeMessage: string;
  suggestions: string[];
  requiresCode: boolean;
};

const SESSION_KEY = "ember-chat-session";

const readSession = () => {
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (stored) return stored;
  } catch {
    /* storage unavailable */
  }
  return crypto.randomUUID().replace(/-/g, "");
};

/** Public chat page for a workflow whose Chat trigger allows anyone with the link. */
export const PublicChat = ({ workflowId }: { workflowId: string }) => {
  const [config, setConfig] = useState<Config | null | "unavailable">(null);
  const [session, setSession] = useState("");
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [codeDraft, setCodeDraft] = useState("");
  const [chatKey, setChatKey] = useState(0);

  useEffect(() => {
    setSession(readSession());
    fetch(`/api/chat/${workflowId}`)
      .then(async (r) => (r.ok ? ((await r.json()) as Config) : "unavailable"))
      .then(setConfig)
      .catch(() => setConfig("unavailable"));
  }, [workflowId]);

  const onSend = useCallback(
    async (message: string) => {
      const response = await fetch(`/api/chat/${workflowId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, sessionId: session, accessCode: code }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 401) setUnlocked(false);
        throw new Error(body.error ?? "The message could not be sent.");
      }
      return body.reply ?? "";
    },
    [workflowId, session, code],
  );

  const newChat = () => {
    const next = crypto.randomUUID().replace(/-/g, "");
    try {
      localStorage.setItem(SESSION_KEY, next);
    } catch {
      /* ignore */
    }
    setSession(next);
    setChatKey((k) => k + 1);
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    setCode(codeDraft);
    setUnlocked(true);
  };

  if (config === null || !session) {
    return (
      <main className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">
        Loading…
      </main>
    );
  }

  if (config === "unavailable") {
    return (
      <main className="flex min-h-svh items-center justify-center p-6">
        <Card className="max-w-sm text-center shadow-none">
          <CardHeader>
            <CardTitle>Chat unavailable</CardTitle>
            <CardDescription>
              This chat does not exist or is not open to the public.
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (config.requiresCode && !unlocked) {
    return (
      <main className="flex min-h-svh items-center justify-center p-6">
        <Card className="w-full max-w-sm shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LockIcon className="size-4" /> Access code
            </CardTitle>
            <CardDescription>
              Enter the code you were given to start chatting.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitCode} className="flex gap-2">
              <Input
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value)}
                type="password"
                autoComplete="off"
                aria-label="Access code"
              />
              <Button type="submit" disabled={!codeDraft}>
                Continue
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-svh max-w-2xl flex-col p-4">
      <header className="flex items-center gap-2 pb-3">
        <MessagesSquareIcon className="size-5 text-primary" />
        <h1 className="text-sm font-semibold">Chat</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-card">
        <ChatWindow
          key={chatKey}
          welcomeMessage={config.welcomeMessage}
          suggestions={config.suggestions}
          onSend={onSend}
          onNewChat={newChat}
        />
      </div>
    </main>
  );
};
