import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.NOTION,
  group: "Apps",
  kind: "action",
  label: "Notion",
  description: "Create a page or append blocks in Notion",
  icon: "/logos/notion.svg",
  defaultVariable: "notion",
  fields: [
    variableNameField("notion"),
    {
      name: "credentialId",
      label: "Notion integration",
      type: "credential",
      credentialType: CredentialType.NOTION,
      required: true,
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      defaultValue: "createPage",
      options: [
        { label: "Create a page in a database", value: "createPage" },
        { label: "Create a page under a page", value: "createPageUnderPage" },
        { label: "Append blocks to a page", value: "appendBlocks" },
      ],
    },
    {
      name: "databaseId",
      label: "Database ID",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["createPage"] },
      description: "The 32-character ID, or the full database URL.",
    },
    {
      name: "parentId",
      label: "Parent page ID",
      type: "text",
      required: true,
      showWhen: {
        field: "operation",
        in: ["createPageUnderPage", "appendBlocks"],
      },
      description: "The 32-character ID, or the full page URL.",
    },
    {
      name: "title",
      label: "Title",
      type: "text",
      required: true,
      showWhen: {
        field: "operation",
        in: ["createPage", "createPageUnderPage"],
      },
    },
    {
      name: "properties",
      label: "Database properties (JSON)",
      type: "json",
      rows: 6,
      showWhen: { field: "operation", in: ["createPage"] },
      placeholder: '{ "Status": { "select": { "name": "In progress" } } }',
    },
    {
      name: "content",
      label: "Blocks (JSON array)",
      type: "json",
      rows: 6,
      placeholder:
        '[{ "object": "block", "type": "paragraph", "paragraph": { "rich_text": [{ "type": "text", "text": { "content": "Hello" } }] } }]',
      description: "Appended after the title, or to the target page.",
    },
  ],
  summary: (d) => {
    const value = d.title ?? d.parentId ?? d.databaseId;
    return typeof value === "string" && value ? value : undefined;
  },
  help: [
    {
      text: "Create an integration at",
      href: "https://www.notion.so/my-integrations",
      linkLabel: "notion.so/my-integrations",
    },
    "Share the database or page with the integration, or the API returns “object_not_found”.",
  ],
  variables: [
    { expr: "{{notion.pageId}}", description: "Created or updated page id" },
    { expr: "{{notion.url}}", description: "Page URL" },
  ],
};
