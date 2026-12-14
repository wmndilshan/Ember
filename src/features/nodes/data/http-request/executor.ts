import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asBool, rowsToRecord } from "../../_shared/params";

type Data = {
  method?: string;
  endpoint?: string;
  query?: unknown;
  headers?: unknown;
  authType?: "none" | "bearer" | "basic" | "header";
  credentialId?: string;
  authHeader?: string;
  bodyType?: "none" | "json" | "form" | "raw";
  body?: string;
  formFields?: unknown;
  rawBody?: string;
  responseFormat?: "auto" | "json" | "text";
  timeoutSec?: string | number;
  neverError?: boolean | string;
  includeHeaders?: boolean | string;
};

export const executor = createExecutor<Data>({
  name: "http-request",
  defaultVariable: "http",
  run: async ({ data, render, secret }) => {
    requireFields("HTTP Request", data, { endpoint: "URL" });
    const method = data.method ?? "GET";
    const headers = rowsToRecord(data.headers, render);

    if (data.authType && data.authType !== "none") {
      const value = await secret(data.credentialId, CredentialType.SECRET);
      if (data.authType === "bearer") headers.Authorization = `Bearer ${value}`;
      else if (data.authType === "basic")
        headers.Authorization = `Basic ${Buffer.from(value).toString("base64")}`;
      else headers[data.authHeader?.trim() || "X-Api-Key"] = value;
    }

    let json: unknown;
    let form: Record<string, string> | undefined;
    let body: string | undefined;
    if (method !== "GET" && method !== "HEAD") {
      if (data.bodyType === "json" && data.body?.trim()) {
        try {
          json = JSON.parse(render(data.body));
        } catch {
          fail("HTTP Request: the body is not valid JSON after templating");
        }
      } else if (data.bodyType === "form") {
        form = rowsToRecord(data.formFields, render);
      } else if (data.bodyType === "raw") {
        body = render(data.rawBody);
      }
    }

    const response = await httpRequest(render(data.endpoint), {
      method,
      headers,
      query: rowsToRecord(data.query, render),
      json,
      form,
      body,
      timeoutMs: (Number(data.timeoutSec) || 30) * 1000,
      throwOnError: !asBool(data.neverError),
      responseType: data.responseFormat ?? "auto",
    });

    return {
      output: {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        data: response.data,
        ...(asBool(data.includeHeaders) ? { headers: response.headers } : {}),
      },
    };
  },
});
