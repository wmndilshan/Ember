import { CredentialType } from "@/generated/prisma";
import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asList } from "../../_shared/params";

const asRecipients = (value: string) =>
  asList(value).map((email) => ({ email }));

export const executor = createExecutor<{
  credentialId?: string;
  from?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  body?: string;
  format?: "text" | "html";
}>({
  name: "sendgrid",
  defaultVariable: "sendgrid",
  run: async ({ data, render, secret }) => {
    requireFields("SendGrid", data, {
      credentialId: "SendGrid API key",
      from: "From",
      to: "To",
      subject: "Subject",
      body: "Body",
    });

    const apiKey = await secret(data.credentialId, CredentialType.SENDGRID);
    const body = render(data.body);

    const result = await httpRequest("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      json: {
        personalizations: [{ to: asRecipients(render(data.to)) }],
        from: { email: render(data.from) },
        subject: render(data.subject),
        content: [
          {
            type: data.format === "html" ? "text/html" : "text/plain",
            value: body,
          },
        ],
        ...(data.cc ? { cc: asRecipients(render(data.cc)) } : {}),
        ...(data.bcc ? { bcc: asRecipients(render(data.bcc)) } : {}),
      },
      responseType: "text",
    });

    return {
      output: {
        messageId: result.headers["x-message-id"],
        status: result.status,
      },
    };
  },
});
