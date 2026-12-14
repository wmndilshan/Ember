import "server-only";
import { tool } from "ai";
import z from "zod";
import { CredentialType } from "@/generated/prisma";
import { fail, requireFields } from "../../../_shared/executor";
import { httpRequest } from "../../../_shared/http";
import { rowsToRecord } from "../../../_shared/params";
import type { BuildContext, ToolRuntime } from "../../subnodes/types";

/** Join a base URL and an agent-supplied path, refusing anything that could leave the base URL. */
export const resolveToolUrl = (
  baseUrl: string,
  path: string | undefined,
): URL => {
  const base = new URL(baseUrl);
  const cleanPath = (path ?? "").trim();
  if (
    /^[a-z][a-z0-9+.-]*:/i.test(cleanPath) ||
    cleanPath.startsWith("//") ||
    cleanPath.includes("..") ||
    cleanPath.includes("\\")
  ) {
    throw new Error("The path must be relative to the base URL");
  }
  const joined = new URL(
    `${base.pathname.replace(/\/$/, "")}/${cleanPath.replace(/^\//, "")}`,
    base.origin,
  );
  if (
    joined.origin !== base.origin ||
    !joined.pathname.startsWith(base.pathname.replace(/\/$/, ""))
  ) {
    throw new Error("The path must stay under the base URL");
  }
  return joined;
};

export const buildHttpTool = async (
  ctx: BuildContext,
): Promise<ToolRuntime> => {
  const data = ctx.data as {
    toolName?: string;
    description?: string;
    baseUrl?: string;
    method?: string;
    credentialId?: string;
    headers?: unknown;
  };
  requireFields("HTTP Request Tool", data, {
    description: "Description",
    baseUrl: "Base URL",
  });
  const baseUrl = ctx.render(data.baseUrl);
  try {
    new URL(baseUrl);
  } catch {
    return fail("HTTP Request Tool: the base URL is not valid");
  }
  const headers = rowsToRecord(data.headers, ctx.render);
  if (data.credentialId)
    headers.Authorization = `Bearer ${await ctx.secret(data.credentialId, CredentialType.SECRET)}`;
  const method = data.method || "GET";

  return {
    name: data.toolName || "call_api",
    tool: tool({
      description: data.description as string,
      inputSchema: z.object({
        path: z
          .string()
          .optional()
          .describe("Path under the base URL, e.g. /weather"),
        query: z
          .record(z.string(), z.string())
          .optional()
          .describe("Query string parameters"),
        body: z
          .string()
          .optional()
          .describe("JSON request body as a string (not for GET)"),
      }),
      execute: async ({ path, query, body }) => {
        try {
          const url = resolveToolUrl(baseUrl, path);
          let json: unknown;
          if (body && method !== "GET") json = JSON.parse(body);
          const response = await httpRequest(url.toString(), {
            method,
            headers,
            query,
            json,
            throwOnError: false,
            timeoutMs: 20_000,
          });
          const text =
            typeof response.data === "string"
              ? response.data
              : JSON.stringify(response.data);
          return {
            status: response.status,
            ok: response.ok,
            data:
              text.length > 8000
                ? `${text.slice(0, 8000)}…(truncated)`
                : response.data,
          };
        } catch (error) {
          return {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }),
  };
};
