import "server-only";
import nodemailer from "nodemailer";
import { getGoogleAccessToken } from "@/features/nodes/apps/_google/auth";
import { CredentialType } from "@/generated/prisma";

export type TestResult = { ok: boolean; message: string };

const get = async (
  url: string,
  headers: Record<string, string> = {},
  init: RequestInit = {},
) => {
  const response = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, any>;
  return { response, body };
};

const apiError = (body: Record<string, any>, fallback: string) =>
  body?.error?.message ??
  body?.message ??
  (typeof body?.error === "string" ? body.error : undefined) ??
  fallback;

const parseJson = <T>(raw: string): T | null => {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const extractKey = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      return String(parsed.value || parsed.apiKey || parsed.key || trimmed);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
};

/** Live check that a stored value actually works against its provider. */
export async function testConnection(
  type: CredentialType,
  raw: string,
): Promise<TestResult> {
  try {
    const key = extractKey(raw);
    switch (type) {
      case CredentialType.SECRET:
        return { ok: true, message: "Generic secrets have nothing to verify." };

      case CredentialType.OPENAI: {
        const { response, body } = await get(
          "https://api.openai.com/v1/models",
          { Authorization: `Bearer ${key}` },
        );
        return response.ok
          ? { ok: true, message: "Connected to OpenAI! Key is valid and active." }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.ANTHROPIC: {
        const { response, body } = await get(
          "https://api.anthropic.com/v1/models",
          {
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
          },
        );
        return response.ok
          ? { ok: true, message: "Connected to Anthropic! Key is valid and active." }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.GEMINI: {
        const { response, body } = await get(
          "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
          { "x-goog-api-key": key },
        );
        return response.ok
          ? { ok: true, message: "Connected to Google Gemini! Key is valid and active." }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.DEEPSEEK: {
        const { response, body } = await get("https://api.deepseek.com/models", {
          Authorization: `Bearer ${key}`,
        });
        return response.ok
          ? { ok: true, message: "Connected to DeepSeek! Key is valid and active." }
          : { ok: false, message: apiError(body, `Authentication failed (HTTP ${response.status})`) };
      }
      case CredentialType.GROQ: {
        const { response, body } = await get("https://api.groq.com/openai/v1/models", {
          Authorization: `Bearer ${key}`,
        });
        return response.ok
          ? { ok: true, message: "Connected to Groq! Key is valid and active." }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.MISTRAL:
      case CredentialType.XAI:
      case CredentialType.OPENROUTER: {
        const endpoint: Record<string, string> = {
          MISTRAL: "https://api.mistral.ai/v1/models",
          XAI: "https://api.x.ai/v1/models",
          OPENROUTER: "https://openrouter.ai/api/v1/key",
        };
        const { response, body } = await get(endpoint[type], {
          Authorization: `Bearer ${key}`,
        });
        return response.ok
          ? { ok: true, message: "The key was accepted." }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.OLLAMA: {
        const c = parseJson<{ baseUrl?: string; apiKey?: string }>(raw);
        const base = (c?.baseUrl || "http://localhost:11434").replace(
          /\/$/,
          "",
        );
        const { response, body } = await get(
          `${base}/api/tags`,
          c?.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {},
        );
        return response.ok
          ? {
              ok: true,
              message: `Connected to Ollama. ${(body.models as unknown[] | undefined)?.length ?? 0} model(s) available.`,
            }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.TELEGRAM: {
        const { body } = await get(`https://api.telegram.org/bot${raw}/getMe`);
        return body.ok
          ? { ok: true, message: `Connected as @${body.result?.username}.` }
          : { ok: false, message: body.description ?? "Invalid bot token." };
      }
      case CredentialType.GITHUB: {
        const { response, body } = await get("https://api.github.com/user", {
          Authorization: `Bearer ${raw}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "ember",
        });
        return response.ok
          ? { ok: true, message: `Authenticated as ${body.login}.` }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.SLACK: {
        const { body } = await get(
          "https://slack.com/api/auth.test",
          { Authorization: `Bearer ${raw}` },
          { method: "POST" },
        );
        return body.ok
          ? { ok: true, message: `Connected to ${body.team} as ${body.user}.` }
          : { ok: false, message: `Slack: ${body.error ?? "invalid token"}` };
      }
      case CredentialType.WHATSAPP: {
        const c = parseJson<{
          accessToken?: string;
          phoneNumberId?: string;
          apiVersion?: string;
        }>(raw);
        if (!c?.accessToken || !c.phoneNumberId)
          return {
            ok: false,
            message: "Access token and phone number ID are required.",
          };
        const { response, body } = await get(
          `https://graph.facebook.com/${c.apiVersion || "v21.0"}/${encodeURIComponent(c.phoneNumberId)}?fields=display_phone_number,verified_name`,
          { Authorization: `Bearer ${c.accessToken}` },
        );
        return response.ok
          ? {
              ok: true,
              message: `Connected to ${body.verified_name ?? "WhatsApp"} (${body.display_phone_number ?? c.phoneNumberId}).`,
            }
          : { ok: false, message: apiError(body, `HTTP ${response.status}`) };
      }
      case CredentialType.SMTP: {
        const c = parseJson<{
          host?: string;
          port?: string | number;
          secure?: string | boolean;
          user?: string;
          pass?: string;
        }>(raw);
        if (!c?.host) return { ok: false, message: "SMTP host is required." };
        const port = Number(c.port) || 587;
        const transport = nodemailer.createTransport({
          host: c.host,
          port,
          secure: c.secure === true || c.secure === "true" || port === 465,
          auth: c.user ? { user: c.user, pass: c.pass } : undefined,
          connectionTimeout: 10_000,
        });
        await transport.verify();
        return { ok: true, message: `Connected to ${c.host}:${port}.` };
      }
      case CredentialType.GOOGLE_SERVICE_ACCOUNT: {
        const account = parseJson<{
          client_email?: string;
          private_key?: string;
        }>(raw);
        if (!account) return { ok: false, message: "Value is not valid JSON." };
        await getGoogleAccessToken(account, [
          "https://www.googleapis.com/auth/drive.readonly",
        ]);
        return {
          ok: true,
          message: `Service account ${account.client_email} can obtain tokens.`,
        };
      }
      default:
        return { ok: false, message: "No test available for this type." };
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
