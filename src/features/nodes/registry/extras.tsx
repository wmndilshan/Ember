"use client";

import type { ComponentType } from "react";
import type { NodeType } from "@/generated/prisma";
import { ChatLink } from "../triggers/chat/extra";
import { GoogleFormScriptButton } from "../triggers/google-form/extra";
import { TelegramWebhookButtons } from "../triggers/telegram/extra";
import type { NodeExtraProps } from "../types";

/** Extra dialog content per node type. Client-only, kept out of the specs so servers can import them. */
export const nodeExtras: Partial<
  Record<NodeType, ComponentType<NodeExtraProps>>
> = {
  GOOGLE_FORM_TRIGGER: GoogleFormScriptButton,
  TELEGRAM_TRIGGER: TelegramWebhookButtons,
  CHAT_TRIGGER: ChatLink,
};
