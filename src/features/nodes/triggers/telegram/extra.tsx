"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";
import type { NodeExtraProps } from "../../types";

/** Registers (or removes) this workflow's webhook with Telegram using the selected bot token. */
export const TelegramWebhookButtons = ({
  webhookUrl,
  workflowId,
  values,
}: NodeExtraProps) => {
  const trpc = useTRPC();
  const register = useMutation(trpc.nodes.telegramWebhook.mutationOptions());
  const credentialId = String(values.credentialId ?? "");
  const updates = String(values.updates ?? "message");

  const run = (action: "register" | "remove") =>
    register.mutate(
      {
        workflowId,
        credentialId,
        url: webhookUrl ?? "",
        updates: updates as "message",
        action,
      },
      {
        onSuccess: (result) =>
          result.ok
            ? toast.success(result.message)
            : toast.error(result.message),
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!credentialId || register.isPending}
        onClick={() => run("register")}
      >
        {register.isPending && <Loader2Icon className="size-4 animate-spin" />}
        Register webhook with Telegram
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!credentialId || register.isPending}
        onClick={() => run("remove")}
      >
        Remove webhook
      </Button>
      <p className="w-full text-xs text-muted-foreground">
        Select the bot secret below first. Telegram needs a public HTTPS URL, so
        set NEXT_PUBLIC_APP_URL to your domain or ngrok URL.
      </p>
    </div>
  );
};
