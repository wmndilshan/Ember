import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asBool, asList } from "../../_shared/params";

type Credentials = {
  accessToken?: string;
  phoneNumberId?: string;
  apiVersion?: string;
};

type Data = {
  credentialId?: string;
  operation?: "sendText" | "sendTemplate" | "sendMedia" | "sendReaction";
  to?: string;
  text?: string;
  previewUrl?: boolean | string;
  templateName?: string;
  languageCode?: string;
  templateParams?: string;
  mediaType?: "image" | "document" | "video" | "audio";
  mediaUrl?: string;
  mediaId?: string;
  caption?: string;
  filename?: string;
  reactToMessageId?: string;
  emoji?: string;
};

/** Meta error codes worth explaining in plain language. */
const META_HINTS: [RegExp, string][] = [
  [
    /\(#131030\)|not in allowed list/i,
    "WhatsApp rejected the recipient. A Meta test number can only message numbers that have been added and verified in the API setup page. Add this number there, or move to a production number.",
  ],
  [
    /\(#131047\)|re-engagement|24 hours/i,
    "Outside the 24-hour window. Free-form text can only be sent within 24 hours of the customer's last message. Use the template message action instead.",
  ],
  [
    /\(#131026\)|undeliverable/i,
    "The message is undeliverable: the recipient may not have WhatsApp or hasn't accepted the latest terms.",
  ],
  [
    /\(#132001\)|template.*does not exist/i,
    "Template not found: check the name and language code match an approved template exactly.",
  ],
  [
    /\b190\b|access token|session has expired/i,
    "The access token is invalid or expired. Temporary tokens last 24 hours; create a permanent system-user token and update the secret.",
  ],
  [
    /\(#100\)|param/i,
    "Meta rejected a parameter. Check the phone number ID in the secret and the recipient number format.",
  ],
];

const explain = (error: unknown): never => {
  const message = error instanceof Error ? error.message : String(error);
  const hint = META_HINTS.find(([pattern]) => pattern.test(message))?.[1];
  return fail(
    hint
      ? `${hint} (Meta said: ${message.replace(/^HTTP \d+ [^:]*: /, "")})`
      : `WhatsApp: ${message}`,
  );
};

export const executor = createExecutor<Data>({
  name: "whatsapp",
  defaultVariable: "whatsapp",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("WhatsApp", data, {
      credentialId: "WhatsApp credentials",
      to: "Recipient phone",
    });
    const { accessToken, phoneNumberId, apiVersion } =
      await jsonSecret<Credentials>(data.credentialId, CredentialType.WHATSAPP);
    if (!accessToken || !phoneNumberId)
      fail("WhatsApp: credentials need an access token and phone number ID");

    const to = render(data.to).replace(/\D/g, "");
    if (!to) fail("WhatsApp: recipient phone has no digits");
    const base = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
    };

    let payload: Record<string, unknown>;
    switch (data.operation ?? "sendText") {
      case "sendText":
        requireFields("WhatsApp", data, { text: "Message" });
        payload = {
          ...base,
          type: "text",
          text: {
            body: render(data.text),
            preview_url: asBool(data.previewUrl),
          },
        };
        break;
      case "sendTemplate": {
        requireFields("WhatsApp", data, { templateName: "Template name" });
        const params = asList(render(data.templateParams).replace(/\n/g, ","));
        payload = {
          ...base,
          type: "template",
          template: {
            name: data.templateName,
            language: { code: data.languageCode || "en_US" },
            ...(params.length
              ? {
                  components: [
                    {
                      type: "body",
                      parameters: params.map((text) => ({
                        type: "text",
                        text,
                      })),
                    },
                  ],
                }
              : {}),
          },
        };
        break;
      }
      case "sendMedia": {
        const kind = data.mediaType ?? "image";
        const id = data.mediaId ? render(data.mediaId).trim() : "";
        const link = data.mediaUrl ? render(data.mediaUrl).trim() : "";
        if (!id && !link) fail("WhatsApp: provide a media URL or a media id");
        payload = {
          ...base,
          type: kind,
          [kind]: {
            ...(id ? { id } : { link }),
            ...(data.caption && kind !== "audio"
              ? { caption: render(data.caption) }
              : {}),
            ...(data.filename && kind === "document"
              ? { filename: render(data.filename) }
              : {}),
          },
        };
        break;
      }
      case "sendReaction":
        requireFields("WhatsApp", data, { reactToMessageId: "Message id" });
        payload = {
          ...base,
          type: "reaction",
          reaction: {
            message_id: render(data.reactToMessageId),
            emoji: data.emoji || "👍",
          },
        };
        break;
      default:
        return fail("WhatsApp: unknown action");
    }

    let response: unknown;
    try {
      ({ data: response } = await httpRequest(
        `https://graph.facebook.com/${apiVersion || "v21.0"}/${encodeURIComponent(phoneNumberId as string)}/messages`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          json: payload,
        },
      ));
    } catch (error) {
      return explain(error);
    }
    // "accepted" only means Meta queued it. Delivery is reported later through status webhooks.
    return {
      output: {
        messageId: (response as { messages?: { id: string }[] }).messages?.[0]
          ?.id,
        to,
        status: "accepted",
      },
    };
  },
});
