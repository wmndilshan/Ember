import nodemailer from "nodemailer";
import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { asList } from "../../_shared/params";

type Smtp = {
  host?: string;
  port?: string | number;
  secure?: string | boolean;
  user?: string;
  pass?: string;
  from?: string;
};

export const executor = createExecutor<{
  credentialId?: string;
  from?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  replyTo?: string;
  subject?: string;
  body?: string;
  format?: "text" | "html";
  attachments?: string;
}>({
  name: "email",
  defaultVariable: "email",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Email", data, {
      credentialId: "SMTP account",
      to: "To",
      subject: "Subject",
      body: "Body",
    });
    const smtp = await jsonSecret<Smtp>(data.credentialId, CredentialType.SMTP);
    if (!smtp.host) fail("Email: the SMTP account needs a host");

    const port = Number(smtp.port) || 587;
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port,
      secure: smtp.secure === true || smtp.secure === "true" || port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 15_000,
    });

    const content = render(data.body);
    const info = await transport.sendMail({
      from: (data.from && render(data.from)) || smtp.from || smtp.user,
      to: render(data.to),
      cc: data.cc ? render(data.cc) : undefined,
      bcc: data.bcc ? render(data.bcc) : undefined,
      replyTo: data.replyTo ? render(data.replyTo) : undefined,
      subject: render(data.subject),
      ...(data.format === "html" ? { html: content } : { text: content }),
      attachments: asList(render(data.attachments)).map((path) => ({ path })),
    });
    return {
      output: {
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
      },
    };
  },
});
