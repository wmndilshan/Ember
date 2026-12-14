type Json = Record<string, any>;

export type WhatsAppEvent = {
  event: "message" | "status";
  from?: string;
  name?: string;
  messageId?: string;
  timestamp?: string;
  type?: string;
  text?: string;
  mediaId?: string;
  mimeType?: string;
  latitude?: number;
  longitude?: number;
  status?: string;
  /** Why a message failed (status events), e.g. "131047: Re-engagement message". */
  error?: string;
  phoneNumberId?: string;
  raw: unknown;
};

/** Text-ish content of a message regardless of its type. */
const messageText = (message: Json): string | undefined => {
  switch (message.type) {
    case "text":
      return message.text?.body;
    case "button":
      return message.button?.text;
    case "interactive":
      return (
        message.interactive?.button_reply?.title ??
        message.interactive?.list_reply?.title
      );
    case "reaction":
      return message.reaction?.emoji;
    default:
      return message[message.type]?.caption;
  }
};

/** Flatten Meta's nested webhook payload into one event per message (and per status, if requested). */
export function parseWhatsAppEvents(
  payload: unknown,
  includeStatuses: boolean,
): WhatsAppEvent[] {
  const events: WhatsAppEvent[] = [];
  const entries: Json[] = (payload as Json)?.entry ?? [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      const value: Json = change.value ?? {};
      const phoneNumberId = value.metadata?.phone_number_id;
      const names = new Map<string, string>(
        (value.contacts ?? []).map((c: Json) => [c.wa_id, c.profile?.name]),
      );

      for (const message of value.messages ?? []) {
        const media = message[message.type] ?? {};
        events.push({
          event: "message",
          from: message.from,
          name: names.get(message.from),
          messageId: message.id,
          timestamp: message.timestamp,
          type: message.type,
          text: messageText(message),
          mediaId: media.id,
          mimeType: media.mime_type,
          latitude: message.location?.latitude,
          longitude: message.location?.longitude,
          phoneNumberId,
          raw: message,
        });
      }

      if (includeStatuses) {
        for (const status of value.statuses ?? []) {
          events.push({
            event: "status",
            from: status.recipient_id,
            messageId: status.id,
            timestamp: status.timestamp,
            status: status.status,
            error: status.errors?.length
              ? status.errors
                  .map((e: Json) =>
                    `${e.code}: ${e.title ?? e.message ?? ""}${e.error_data?.details ? ` — ${e.error_data.details}` : ""}`.trim(),
                  )
                  .join("; ")
              : undefined,
            phoneNumberId,
            raw: status,
          });
        }
      }
    }
  }
  return events;
}
