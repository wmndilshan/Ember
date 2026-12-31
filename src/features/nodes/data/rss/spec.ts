import { RssIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.RSS_READ,
  group: "Data",
  kind: "action",
  label: "RSS Read",
  description: "Read the items of an RSS or Atom feed",
  icon: RssIcon,
  defaultVariable: "rss",
  fields: [
    variableNameField("rss"),
    {
      name: "url",
      label: "Feed URL",
      type: "text",
      required: true,
      placeholder: "https://example.com/feed.xml",
    },
    {
      name: "limit",
      label: "Max items",
      type: "number",
      defaultValue: "20",
      description: "Drop older items beyond this many.",
    },
  ],
  summary: (d) =>
    d.url ? String(d.url).replace(/^https?:\/\//, "") : undefined,
  variables: [
    {
      expr: "{{rss.items}}",
      description: "Feed items (title, link, description, publishedAt)",
    },
    { expr: "{{rss.title}}", description: "Feed title" },
    { expr: "{{rss.count}}", description: "Number of items returned" },
  ],
};
