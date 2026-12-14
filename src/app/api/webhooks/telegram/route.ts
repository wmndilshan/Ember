import { type NextRequest, NextResponse } from "next/server";
import { startWorkflowRun } from "@/engine/start";
import {
  jsonError,
  resolveTrigger,
  safeEqual,
  telegramSecret,
} from "@/features/nodes/triggers/server";
import { NodeType } from "@/generated/prisma";

type Update = {
  update_id: number;
  message?: Record<string, any>;
  edited_message?: Record<string, any>;
  callback_query?: Record<string, any>;
};

const toEvent = (update: Update, listen: string) => {
  const message = update.message ?? update.edited_message;
  if (message && listen !== "callback_query") {
    return {
      kind: "message",
      updateId: update.update_id,
      chatId: message.chat?.id,
      messageId: message.message_id,
      text: message.text ?? message.caption,
      date: message.date,
      from: {
        id: message.from?.id,
        username: message.from?.username,
        firstName: message.from?.first_name,
      },
      raw: update,
    };
  }
  const query = update.callback_query;
  if (query && listen !== "message") {
    return {
      kind: "callback_query",
      updateId: update.update_id,
      chatId: query.message?.chat?.id,
      messageId: query.message?.message_id,
      text: query.data,
      callbackQueryId: query.id,
      from: {
        id: query.from?.id,
        username: query.from?.username,
        firstName: query.from?.first_name,
      },
      raw: update,
    };
  }
  return null;
};

export async function POST(request: NextRequest) {
  try {
    const trigger = await resolveTrigger(
      new URL(request.url).searchParams.get("workflowId"),
      NodeType.TELEGRAM_TRIGGER,
    );
    if ("error" in trigger) return trigger.error;

    const expected = trigger.secret
      ? telegramSecret(trigger.secret, trigger.workflowId)
      : "";
    const provided =
      request.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (!expected || !safeEqual(provided, expected))
      return jsonError("Invalid secret token", 401);

    const event = toEvent(
      (await request.json()) as Update,
      String(trigger.data.updates ?? "message"),
    );
    if (event) {
      await startWorkflowRun({
        workflowId: trigger.workflowId,
        triggerType: NodeType.TELEGRAM_TRIGGER,
        mode: "webhook",
        initialData: { telegram: event },
      });
    }
    // Always 200 so Telegram doesn't retry updates we chose to ignore.
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return jsonError("Failed to process Telegram update", 500);
  }
}
