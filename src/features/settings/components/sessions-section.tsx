"use client";

import { formatDistanceToNow } from "date-fns";
import { LaptopIcon, Loader2Icon, SmartphoneIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { describeDevice } from "../lib/user-agent";
import { Section } from "./section";

type SessionRow = {
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export const SessionsSection = () => {
  const { data: current } = authClient.useSession();
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await authClient.listSessions();
    setSessions(
      ((data ?? []) as SessionRow[]).sort(
        (a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt),
      ),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (token: string) => {
    setBusy(token);
    const { error } = await authClient.revokeSession({ token });
    setBusy(null);
    if (error)
      toast.error(error.message ?? "The session could not be revoked.");
    else {
      toast.success("Session revoked.");
      void load();
    }
  };

  const revokeOthers = async () => {
    setBusy("all");
    const { error } = await authClient.revokeOtherSessions();
    setBusy(null);
    if (error)
      toast.error(error.message ?? "Other sessions could not be revoked.");
    else {
      toast.success("Signed out of all other devices.");
      void load();
    }
  };

  const others =
    sessions?.filter((s) => s.token !== current?.session.token) ?? [];

  return (
    <Section
      id="sessions"
      title="Active sessions"
      description="Devices that are currently signed in to your account."
      footer={
        others.length > 0 ? (
          <Button
            variant="outline"
            onClick={revokeOthers}
            disabled={busy !== null}
          >
            {busy === "all" && <Loader2Icon className="size-4 animate-spin" />}
            Sign out all other devices
          </Button>
        ) : undefined
      }
    >
      {sessions === null && (
        <p className="px-6 py-5 text-sm text-muted-foreground">
          Loading sessions…
        </p>
      )}
      {sessions?.length === 0 && (
        <p className="px-6 py-5 text-sm text-muted-foreground">
          No active sessions found.
        </p>
      )}
      {sessions?.map((session) => {
        const isCurrent = session.token === current?.session.token;
        const device = describeDevice(session.userAgent);
        const Icon = /iOS|Android/.test(device) ? SmartphoneIcon : LaptopIcon;
        return (
          <div
            key={session.token}
            className="flex items-center gap-4 px-6 py-4 [&:not(:first-child)]:border-t"
          >
            <Icon className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {device}
                {isCurrent && <Badge variant="secondary">This device</Badge>}
              </p>
              <p className="text-xs text-muted-foreground">
                {session.ipAddress || "Unknown IP"} · active{" "}
                {formatDistanceToNow(new Date(session.updatedAt), {
                  addSuffix: true,
                })}
              </p>
            </div>
            {!isCurrent && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => revoke(session.token)}
              >
                {busy === session.token && (
                  <Loader2Icon className="size-4 animate-spin" />
                )}
                Revoke
              </Button>
            )}
          </div>
        );
      })}
    </Section>
  );
};
