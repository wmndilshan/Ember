import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";

type TwilioSecret = {
  accountSid?: string;
  authToken?: string;
  from?: string;
};

export const executor = createExecutor<{
  credentialId?: string;
  to?: string;
  from?: string;
  body?: string;
}>({
  name: "twilio",
  defaultVariable: "sms",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Twilio", data, {
      credentialId: "Twilio credentials",
      to: "To",
      body: "Message",
    });

    const account = await jsonSecret<TwilioSecret>(
      data.credentialId,
      CredentialType.TWILIO,
    );
    const accountSid = account.accountSid;
    const authToken = account.authToken;
    if (!accountSid || !authToken)
      return fail("Twilio: the credential needs an Account SID and auth token");

    const fromNumber = render(data.from).trim() || account.from;
    if (!fromNumber)
      return fail("Twilio: set a From number in the node or the credential");

    const result = await httpRequest(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: "POST",
        form: {
          To: render(data.to).trim(),
          From: fromNumber,
          Body: render(data.body),
        },
        headers: {
          Authorization: `Basic ${Buffer.from(
            `${accountSid}:${authToken}`,
          ).toString("base64")}`,
        },
      },
    );
    const message = result.data as {
      sid?: string;
      status?: string;
      to?: string;
    };
    return {
      output: {
        sid: message.sid,
        status: message.status,
        to: message.to,
      },
    };
  },
});
