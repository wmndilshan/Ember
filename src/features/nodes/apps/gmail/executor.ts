import { CredentialType } from "@/generated/prisma";
import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { getGoogleAccessToken } from "../_google/auth";

/** Encode a header value that may contain non-ASCII text (RFC 2047). */
const encodeHeader = (value: string) =>
  /^[\x20-\x7e]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;

export const executor = createExecutor<{
  credentialId?: string;
  sendAs?: string;
  fromName?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  body?: string;
  format?: "text" | "html";
}>({
  name: "gmail",
  defaultVariable: "gmail",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Gmail", data, {
      credentialId: "Service account",
      sendAs: "Send as",
      to: "To",
      subject: "Subject",
      body: "Body",
    });
    const sendAs = render(data.sendAs).trim();
    const token = await getGoogleAccessToken(
      await jsonSecret(
        data.credentialId,
        CredentialType.GOOGLE_SERVICE_ACCOUNT,
      ),
      ["https://www.googleapis.com/auth/gmail.send"],
      sendAs,
    );

    const from = data.fromName
      ? `${encodeHeader(render(data.fromName))} <${sendAs}>`
      : sendAs;
    const message = [
      `From: ${from}`,
      `To: ${render(data.to)}`,
      ...(data.cc ? [`Cc: ${render(data.cc)}`] : []),
      ...(data.bcc ? [`Bcc: ${render(data.bcc)}`] : []),
      `Subject: ${encodeHeader(render(data.subject))}`,
      "MIME-Version: 1.0",
      `Content-Type: text/${data.format === "html" ? "html" : "plain"}; charset="UTF-8"`,
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(render(data.body)).toString("base64"),
    ].join("\r\n");

    const { data: res } = await httpRequest(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        json: { raw: Buffer.from(message).toString("base64url") },
      },
    );
    const sent = res as { id: string; threadId: string };
    return { output: { id: sent.id, threadId: sent.threadId } };
  },
});
