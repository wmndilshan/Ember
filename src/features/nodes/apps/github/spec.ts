import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

const NEEDS_NUMBER = [
  "get_issue",
  "create_comment",
  "close_issue",
  "add_labels",
];

export const spec: NodeSpec = {
  type: NodeType.GITHUB,
  group: "Apps",
  kind: "action",
  label: "GitHub",
  description: "Create, read and update issues and comments",
  icon: "/logos/github.svg",
  defaultVariable: "github",
  fields: [
    variableNameField("github"),
    {
      name: "credentialId",
      label: "Personal access token",
      type: "credential",
      credentialType: CredentialType.GITHUB,
      required: true,
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      required: true,
      defaultValue: "create_issue",
      options: [
        { label: "Create issue", value: "create_issue" },
        { label: "Get issue", value: "get_issue" },
        { label: "List issues", value: "list_issues" },
        { label: "Comment on issue / PR", value: "create_comment" },
        { label: "Close issue", value: "close_issue" },
        { label: "Add labels", value: "add_labels" },
      ],
    },
    {
      name: "owner",
      label: "Owner",
      type: "text",
      required: true,
      placeholder: "octocat",
    },
    {
      name: "repo",
      label: "Repository",
      type: "text",
      required: true,
      placeholder: "hello-world",
    },
    {
      name: "issueNumber",
      label: "Issue / PR number",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: NEEDS_NUMBER },
    },
    {
      name: "title",
      label: "Title",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["create_issue"] },
    },
    {
      name: "body",
      label: "Body",
      type: "textarea",
      rows: 5,
      showWhen: { field: "operation", in: ["create_issue", "create_comment"] },
    },
    {
      name: "labels",
      label: "Labels (comma-separated)",
      type: "text",
      showWhen: { field: "operation", in: ["create_issue", "add_labels"] },
    },
    {
      name: "assignees",
      label: "Assignees (comma-separated)",
      type: "text",
      showWhen: { field: "operation", in: ["create_issue"] },
    },
    {
      name: "state",
      label: "State",
      type: "select",
      defaultValue: "open",
      options: ["open", "closed", "all"].map((s) => ({ label: s, value: s })),
      showWhen: { field: "operation", in: ["list_issues"] },
    },
    {
      name: "perPage",
      label: "Max results",
      type: "number",
      defaultValue: "30",
      showWhen: { field: "operation", in: ["list_issues"] },
    },
  ],
  summary: (d) =>
    d.owner && d.repo
      ? `${d.operation ?? "create_issue"} · ${d.owner}/${d.repo}`
      : undefined,
  variables: [
    { expr: "{{github.url}}", description: "URL of the issue/comment" },
    { expr: "{{github.number}}", description: "Issue number" },
    { expr: "{{json github.issues}}", description: "Issues (list operation)" },
  ],
};
