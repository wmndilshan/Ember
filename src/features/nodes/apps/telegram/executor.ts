import { CredentialType } from "@/generated/prisma";
import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asBool } from "../../_shared/params";

export const executor = createExecutor<{
  credentialId?: string;
  operation?: "sendMessage" | "sendPhoto" | "sendDocument";
  chatId?: string;
  text?: string;
  fileUrl?: string;
  caption?: string;
  parseMode?: string;
  replyTo?: string;
  silent?: boolean | string;
  disablePreview?: boolean | string;
}>({
  name: "telegram",
  defaultVariable: "telegram",
  run: async ({ data, render, secret }) => {
    requireFields("Telegram", data, {
      credentialId: "Bot token",
      chatId: "Chat ID",
    });
    const operation = data.operation ?? "sendMessage";
    const token = await secret(data.credentialId, CredentialType.TELEGRAM);

    const common = {
      chat_id: render(data.chatId),
      parse_mode:
        data.parseMode && data.parseMode !== "none"
          ? data.parseMode
          : undefined,
      disable_notification: asBool(data.silent) || undefined,
      reply_to_message_id: data.replyTo
        ? Number(render(data.replyTo)) || undefined
        : undefined,
    };

    let payload: Record<string, unknown>;
    if (operation === "sendMessage") {
      requireFields("Telegram", data, { text: "Message" });
      payload = {
        ...common,
        text: render(data.text),
        disable_web_page_preview: asBool(data.disablePreview) || undefined,
      };
    } else {
      requireFields("Telegram", data, { fileUrl: "File URL" });
      payload = {
        ...common,
        [operation === "sendPhoto" ? "photo" : "document"]: render(
          data.fileUrl,
        ),
        caption: data.caption ? render(data.caption) : undefined,
      };
    }

    const { data: response } = await httpRequest(
      `https://api.telegram.org/bot${token}/${operation}`,
      {
        method: "POST",
        json: payload,
      },
    );
    const result = (
      response as { result?: { message_id?: number; chat?: { id?: number } } }
    ).result;
    return {
      output: { messageId: result?.message_id, chatId: result?.chat?.id },
    };
  },
});
