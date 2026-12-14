"use client";

import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { NodeExtraProps } from "../../types";

/** Shows the shareable chat link once public access is switched on. */
export const ChatLink = ({ workflowId, values }: NodeExtraProps) => {
  const isPublic =
    values.publicAccess === true || values.publicAccess === "true";
  if (!isPublic) return null;

  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const url = `${base}/chat/${workflowId}`;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Public chat link</p>
      <div className="flex gap-2">
        <Input value={url} readOnly className="font-mono text-sm" />
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Copy link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Link copied");
            } catch {
              toast.error("The link could not be copied");
            }
          }}
        >
          <CopyIcon className="size-4" />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Save the workflow after changing these settings. The link only works
        while this trigger exists and public access is on.
      </p>
    </div>
  );
};
