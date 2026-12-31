import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";

const API = "https://api.notion.com/v1";

/** Notion accepts a UUID or a URL that contains one. */
export const extractNotionId = (value: string): string => {
  const trimmed = value.trim();
  const match = trimmed.match(
    /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i,
  );
  const id = match ? match[0] : undefined;
  if (!id) fail("Notion: expected an ID or a Notion URL");
  return (id as string).replace(/-/g, "");
};

export const executor = createExecutor<{
  credentialId?: string;
  operation?: "createPage" | "createPageUnderPage" | "appendBlocks";
  databaseId?: string;
  parentId?: string;
  title?: string;
  properties?: string;
  content?: string;
}>({
  name: "notion",
  defaultVariable: "notion",
  run: async ({ data, render, secret }) => {
    requireFields("Notion", data, {
      credentialId: "Notion integration",
      operation: "Operation",
    });

    const token = await secret(data.credentialId, CredentialType.NOTION);
    const headers = {
      Authorization: `Bearer ${token}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    };

    const blocks = (() => {
      const raw = render(data.content).trim();
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return fail("Notion: blocks must be a JSON array");
      }
    })();

    const url = (path: string) => `${API}${path}`;

    if (data.operation === "appendBlocks") {
      requireFields("Notion", data, { parentId: "Parent page ID" });
      if (!blocks.length) fail("Notion: add at least one block to append");
      const pageId = extractNotionId(render(data.parentId));
      const result = await httpRequest(url(`/blocks/${pageId}/children`), {
        method: "PATCH",
        headers,
        json: { children: blocks },
      });
      const payload = result.data as { results?: unknown[] };
      return {
        output: { pageId, appended: payload.results?.length ?? blocks.length },
      };
    }

    requireFields("Notion", data, { title: "Title" });
    const title = render(data.title);

    const properties: Record<string, unknown> = {};
    if (data.operation === "createPage") {
      requireFields("Notion", data, { databaseId: "Database ID" });
      const raw = render(data.properties).trim();
      let extra: Record<string, unknown> = {};
      if (raw) {
        try {
          extra = JSON.parse(raw);
        } catch {
          return fail("Notion: properties must be a JSON object");
        }
      }
      // Notion requires the title property; "title" is the conventional name.
      properties.title = {
        title: [{ type: "text", text: { content: title } }],
      };
      Object.assign(properties, extra);
    } else {
      properties.title = {
        title: [{ type: "text", text: { content: title } }],
      };
    }

    const parent =
      data.operation === "createPage"
        ? { database_id: extractNotionId(render(data.databaseId)) }
        : { page_id: extractNotionId(render(data.parentId)) };

    const created = await httpRequest(url("/pages"), {
      method: "POST",
      headers,
      json: {
        parent,
        properties,
        ...(blocks.length ? { children: blocks } : {}),
      },
    });
    const page = created.data as { id?: string; url?: string };

    return { output: { pageId: page.id, url: page.url } };
  },
});
