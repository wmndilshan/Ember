import { NonRetriableError } from "inngest";
import { assertPublicHost } from "@/lib/net";

export type HttpOptions = {
  method?: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  /** JSON body. */
  json?: unknown;
  /** application/x-www-form-urlencoded body. */
  form?: Record<string, string>;
  /** Raw body (string / FormData / Buffer). */
  body?: BodyInit;
  timeoutMs?: number;
  /** Throw on non-2xx responses (default true). */
  throwOnError?: boolean;
  responseType?: "auto" | "json" | "text";
};

export type HttpResult = {
  status: number;
  statusText: string;
  ok: boolean;
  data: unknown;
  headers: Record<string, string>;
};

const describe = (data: unknown) => {
  if (typeof data === "string") return data.slice(0, 300);
  const message =
    (data as {
      error?: { message?: string } | string;
      message?: string;
      description?: string;
    } | null) ?? {};
  const text =
    (typeof message.error === "object"
      ? message.error?.message
      : message.error) ??
    message.message ??
    message.description;
  return (text ?? JSON.stringify(data)).slice(0, 300);
};

/** Thin fetch wrapper: query strings, JSON/form bodies, timeout, parsed response, readable errors. */
export async function httpRequest(
  url: string,
  options: HttpOptions = {},
): Promise<HttpResult> {
  const {
    method = "GET",
    query,
    json,
    form,
    body,
    timeoutMs = 30_000,
    throwOnError = true,
    responseType = "auto",
  } = options;
  const headers: Record<string, string> = { ...options.headers };

  const target = new URL(url);
  for (const [key, value] of Object.entries(query ?? {}))
    target.searchParams.append(key, value);

  let payload: BodyInit | undefined = body;
  if (json !== undefined) {
    payload = JSON.stringify(json);
    headers["Content-Type"] ??= "application/json";
  } else if (form) {
    payload = new URLSearchParams(form).toString();
    headers["Content-Type"] ??= "application/x-www-form-urlencoded";
  }

  let response: Response;
  try {
    // Redirects are followed by hand so every hop is checked against the private-network guard.
    let current = target;
    let currentMethod = method;
    let currentBody =
      method === "GET" || method === "HEAD" ? undefined : payload;
    for (let hop = 0; ; hop++) {
      await assertPublicHost(current.hostname);
      response = await fetch(current, {
        method: currentMethod,
        headers,
        body: currentBody,
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) break;
      if (hop >= 5) throw new Error("Too many redirects");
      current = new URL(location, current);
      if (response.status !== 307 && response.status !== 308) {
        currentMethod = "GET";
        currentBody = undefined;
      }
    }
  } catch (error) {
    if (
      error instanceof Error &&
      /private network|could not be resolved|Too many redirects/.test(
        error.message,
      )
    ) {
      throw new NonRetriableError(error.message);
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      error instanceof Error && error.name === "TimeoutError"
        ? `Request timed out after ${timeoutMs / 1000}s`
        : `Request failed: ${reason}`,
    );
  }

  const text = await response.text();
  const isJson = response.headers.get("content-type")?.includes("json");
  let data: unknown = text;
  if (responseType === "json" || (responseType === "auto" && isJson)) {
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
  }

  const result: HttpResult = {
    status: response.status,
    statusText: response.statusText,
    ok: response.ok,
    data,
    headers: Object.fromEntries(response.headers),
  };

  if (!response.ok && throwOnError) {
    const message = `HTTP ${response.status} ${response.statusText}: ${describe(data)}`;
    // Client errors won't succeed on retry; server errors might.
    if (
      response.status >= 400 &&
      response.status < 500 &&
      response.status !== 429
    )
      throw new NonRetriableError(message);
    throw new Error(message);
  }
  return result;
}
