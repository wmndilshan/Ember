import { CredentialType } from "@/generated/prisma";
import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asList } from "../../_shared/params";

type Issue = {
  id: number;
  number: number;
  html_url: string;
  title?: string;
  state?: string;
  body?: string | null;
};

export const executor = createExecutor<{
  credentialId?: string;
  operation?: string;
  owner?: string;
  repo?: string;
  issueNumber?: string;
  title?: string;
  body?: string;
  labels?: string;
  assignees?: string;
  state?: string;
  perPage?: string | number;
}>({
  name: "github",
  defaultVariable: "github",
  run: async ({ data, render, secret }) => {
    requireFields("GitHub", data, {
      credentialId: "Token",
      owner: "Owner",
      repo: "Repository",
    });
    const token = await secret(data.credentialId, CredentialType.GITHUB);
    const repo = `https://api.github.com/repos/${encodeURIComponent(render(data.owner))}/${encodeURIComponent(render(data.repo))}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ember",
    };
    const call = async <T>(
      path: string,
      method = "GET",
      json?: unknown,
      query?: Record<string, string>,
    ) =>
      (await httpRequest(`${repo}${path}`, { method, headers, json, query }))
        .data as T;
    const issuePath = () => {
      requireFields("GitHub", data, { issueNumber: "Issue number" });
      return `/issues/${encodeURIComponent(render(data.issueNumber))}`;
    };
    const summarize = (issue: Issue) => ({
      id: issue.id,
      number: issue.number,
      url: issue.html_url,
      title: issue.title,
      state: issue.state,
    });

    switch (data.operation ?? "create_issue") {
      case "create_issue": {
        requireFields("GitHub", data, { title: "Title" });
        const labels = asList(render(data.labels));
        const assignees = asList(render(data.assignees));
        const issue = await call<Issue>("/issues", "POST", {
          title: render(data.title),
          body: render(data.body) || undefined,
          ...(labels.length ? { labels } : {}),
          ...(assignees.length ? { assignees } : {}),
        });
        return { output: summarize(issue) };
      }
      case "get_issue": {
        const issue = await call<Issue>(issuePath());
        return { output: { ...summarize(issue), body: issue.body } };
      }
      case "list_issues": {
        const issues = await call<Issue[]>("/issues", "GET", undefined, {
          state: data.state || "open",
          per_page: String(Math.min(Number(data.perPage) || 30, 100)),
        });
        return {
          output: { issues: issues.map(summarize), count: issues.length },
        };
      }
      case "create_comment": {
        requireFields("GitHub", data, { body: "Body" });
        const comment = await call<{ id: number; html_url: string }>(
          `${issuePath()}/comments`,
          "POST",
          { body: render(data.body) },
        );
        return { output: { id: comment.id, url: comment.html_url } };
      }
      case "close_issue": {
        const issue = await call<Issue>(issuePath(), "PATCH", {
          state: "closed",
        });
        return { output: summarize(issue) };
      }
      case "add_labels": {
        const labels = asList(render(data.labels));
        requireFields(
          "GitHub",
          { labels: labels.join(",") },
          { labels: "Labels" },
        );
        const result = await call<{ name: string }[]>(
          `${issuePath()}/labels`,
          "POST",
          { labels },
        );
        return { output: { labels: result.map((l) => l.name) } };
      }
      default:
        throw new Error(`GitHub: unknown operation "${data.operation}"`);
    }
  },
});
