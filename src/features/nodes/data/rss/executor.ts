import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";

export type FeedItem = {
  title: string;
  link: string;
  description: string;
  publishedAt: string | null;
};

export type Feed = {
  title: string;
  link: string;
  items: FeedItem[];
};

const decode = (value: string) =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();

const firstTag = (xml: string, tag: string): string | null => {
  const match = xml.match(
    new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"),
  );
  return match ? decode(match[1]) : null;
};

/** Parse the parts of RSS 2.0 and Atom that a workflow usually needs. */
export const parseFeed = (xml: string): Feed => {
  const trimmed = xml.trim();
  if (!trimmed) return { title: "", link: "", items: [] };

  const isAtom = /<feed[\s>]/i.test(trimmed);
  const entryRegex = isAtom
    ? /<entry>([\s\S]*?)<\/entry>/gi
    : /<item>([\s\S]*?)<\/item>/gi;
  const items: FeedItem[] = [];

  for (const match of trimmed.matchAll(entryRegex)) {
    const block = match[1] ?? "";
    const link =
      firstTag(block, "link") ??
      (isAtom ? (block.match(/<link[^>]+href="([^"]+)"/i)?.[1] ?? null) : null);
    const published =
      firstTag(block, "pubDate") ??
      firstTag(block, "published") ??
      firstTag(block, "updated");
    items.push({
      title: firstTag(block, "title") ?? "",
      link: link ?? "",
      description:
        firstTag(block, "description") ?? firstTag(block, "summary") ?? "",
      publishedAt: published,
    });
  }

  return {
    title: firstTag(trimmed, "title") ?? "",
    link: firstTag(trimmed, "link") ?? "",
    items,
  };
};

export const executor = createExecutor<{
  url?: string;
  limit?: string | number;
}>({
  name: "rss",
  defaultVariable: "rss",
  run: async ({ data, render }) => {
    requireFields("RSS Read", data, { url: "Feed URL" });
    const url = render(data.url).trim();
    const response = await httpRequest(url, {
      responseType: "text",
      timeoutMs: 20_000,
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    });
    const feed = parseFeed(String(response.data));
    const limit = Math.max(Number(data.limit) || 0, 0);
    const items = limit > 0 ? feed.items.slice(0, limit) : feed.items;
    return {
      output: {
        title: feed.title,
        link: feed.link,
        items,
        count: items.length,
      },
    };
  },
});
