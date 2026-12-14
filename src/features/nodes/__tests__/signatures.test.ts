import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseWhatsAppEvents } from "@/app/api/webhooks/whatsapp/parse";
import {
  telegramSecret,
  verifyHubSignature,
  verifyStripeSignature,
} from "../triggers/server";

describe("verifyStripeSignature", () => {
  const secret = "whsec_test";
  const body = '{"id":"evt_1"}';
  const sign = (t: number, s = secret) =>
    `t=${t},v1=${createHmac("sha256", s).update(`${t}.${body}`).digest("hex")}`;
  const now = Math.floor(Date.now() / 1000);

  it("accepts a valid signature", () =>
    expect(verifyStripeSignature(body, sign(now), secret)).toBe(true));
  it("rejects a wrong secret", () =>
    expect(verifyStripeSignature(body, sign(now, "other"), secret)).toBe(
      false,
    ));
  it("rejects a tampered body", () =>
    expect(verifyStripeSignature(`${body} `, sign(now), secret)).toBe(false));
  it("rejects stale timestamps", () =>
    expect(verifyStripeSignature(body, sign(now - 3600), secret)).toBe(false));
  it("rejects a missing header", () =>
    expect(verifyStripeSignature(body, null, secret)).toBe(false));
});

describe("verifyHubSignature", () => {
  const body = '{"object":"whatsapp_business_account"}';
  const header = `sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`;
  it("accepts a valid signature", () =>
    expect(verifyHubSignature(body, header, "app-secret")).toBe(true));
  it("rejects a wrong secret", () =>
    expect(verifyHubSignature(body, header, "nope")).toBe(false));
  it("rejects a malformed header", () =>
    expect(verifyHubSignature(body, "abc", "app-secret")).toBe(false));
});

describe("telegramSecret", () => {
  it("is deterministic and token/workflow specific", () => {
    expect(telegramSecret("tok", "wf1")).toBe(telegramSecret("tok", "wf1"));
    expect(telegramSecret("tok", "wf1")).not.toBe(telegramSecret("tok", "wf2"));
    expect(telegramSecret("tok", "wf1")).toMatch(/^[A-Za-z0-9_-]{1,256}$/);
  });
});

describe("parseWhatsAppEvents", () => {
  const payload = (value: object) => ({
    entry: [
      {
        changes: [
          { value: { metadata: { phone_number_id: "123" }, ...value } },
        ],
      },
    ],
  });

  it("flattens text messages with contact names", () => {
    const events = parseWhatsAppEvents(
      payload({
        contacts: [{ wa_id: "9477", profile: { name: "Ada" } }],
        messages: [
          {
            from: "9477",
            id: "wamid.1",
            timestamp: "1",
            type: "text",
            text: { body: "Hi" },
          },
        ],
      }),
      false,
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      event: "message",
      from: "9477",
      name: "Ada",
      text: "Hi",
      type: "text",
      messageId: "wamid.1",
      phoneNumberId: "123",
    });
  });

  it("extracts media ids and captions", () => {
    const [event] = parseWhatsAppEvents(
      payload({
        messages: [
          {
            from: "1",
            id: "m",
            type: "image",
            image: { id: "media-9", mime_type: "image/jpeg", caption: "look" },
          },
        ],
      }),
      false,
    );
    expect(event).toMatchObject({
      mediaId: "media-9",
      mimeType: "image/jpeg",
      text: "look",
    });
  });

  it("reads interactive button replies", () => {
    const [event] = parseWhatsAppEvents(
      payload({
        messages: [
          {
            from: "1",
            id: "m",
            type: "interactive",
            interactive: { button_reply: { title: "Yes" } },
          },
        ],
      }),
      false,
    );
    expect(event.text).toBe("Yes");
  });

  it("ignores statuses unless requested", () => {
    const body = payload({
      statuses: [{ id: "m", status: "read", recipient_id: "1" }],
    });
    expect(parseWhatsAppEvents(body, false)).toHaveLength(0);
    expect(parseWhatsAppEvents(body, true)[0]).toMatchObject({
      event: "status",
      status: "read",
    });
  });

  it("includes the failure reason on failed status events", () => {
    const [event] = parseWhatsAppEvents(
      payload({
        statuses: [
          {
            id: "m",
            status: "failed",
            recipient_id: "1",
            errors: [
              {
                code: 131047,
                title: "Re-engagement message",
                error_data: { details: "more than 24 hours have passed" },
              },
            ],
          },
        ],
      }),
      true,
    );
    expect(event).toMatchObject({
      status: "failed",
      error: "131047: Re-engagement message — more than 24 hours have passed",
    });
  });

  it("tolerates empty payloads", () => {
    expect(parseWhatsAppEvents({}, true)).toEqual([]);
    expect(parseWhatsAppEvents(null, true)).toEqual([]);
  });
});
