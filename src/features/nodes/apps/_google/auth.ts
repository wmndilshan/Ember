import "server-only";
import { createSign } from "node:crypto";
import { fail } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";

export type ServiceAccount = {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
};

const base64url = (input: string | Buffer) =>
  Buffer.from(input).toString("base64url");

/**
 * Exchange a service-account key for an access token (JWT bearer flow).
 * Pass `subject` to impersonate a Workspace user (domain-wide delegation).
 */
export const getGoogleAccessToken = async (
  account: ServiceAccount,
  scopes: string[],
  subject?: string,
): Promise<string> => {
  if (!account.client_email || !account.private_key) {
    return fail(
      "Google: service account JSON needs client_email and private_key",
    );
  }
  const tokenUri = account.token_uri ?? "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);

  const unsigned = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: scopes.join(" "),
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
      ...(subject ? { sub: subject } : {}),
    }),
  )}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(account.private_key);

  const { data } = await httpRequest(tokenUri, {
    method: "POST",
    form: {
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${base64url(signature)}`,
    },
  });
  return (data as { access_token: string }).access_token;
};
