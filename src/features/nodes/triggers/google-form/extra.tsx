"use client";

import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generateGoogleFormScript } from "./script";

export const GoogleFormScriptButton = ({
  webhookUrl,
}: {
  webhookUrl?: string;
}) => (
  <Button
    type="button"
    variant="outline"
    size="sm"
    disabled={!webhookUrl}
    onClick={async () => {
      try {
        await navigator.clipboard.writeText(
          generateGoogleFormScript(webhookUrl ?? ""),
        );
        toast.success("Script copied to clipboard");
      } catch {
        toast.error("Failed to copy script");
      }
    }}
  >
    <CopyIcon className="size-4" />
    Copy Google Apps Script
  </Button>
);
