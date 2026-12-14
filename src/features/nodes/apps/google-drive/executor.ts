import { CredentialType } from "@/generated/prisma";
import { createExecutor, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { getGoogleAccessToken } from "../_google/auth";

type DriveFile = {
  id: string;
  name: string;
  mimeType?: string;
  webViewLink?: string;
};
const API = "https://www.googleapis.com/drive/v3/files";

export const executor = createExecutor<{
  credentialId?: string;
  operation?: "list" | "upload" | "download" | "createFolder" | "delete";
  query?: string;
  fileId?: string;
  fileName?: string;
  folderName?: string;
  content?: string;
  mimeType?: string;
  folderId?: string;
}>({
  name: "google-drive",
  defaultVariable: "drive",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Google Drive", data, { credentialId: "Service account" });
    const token = await getGoogleAccessToken(
      await jsonSecret(
        data.credentialId,
        CredentialType.GOOGLE_SERVICE_ACCOUNT,
      ),
      ["https://www.googleapis.com/auth/drive"],
    );
    const headers = { Authorization: `Bearer ${token}` };
    const parent = data.folderId?.trim()
      ? [render(data.folderId).trim()]
      : undefined;

    switch (data.operation ?? "list") {
      case "upload": {
        requireFields("Google Drive", data, { fileName: "File name" });
        const boundary = `ember-${Date.now()}`;
        const metadata = {
          name: render(data.fileName),
          ...(parent ? { parents: parent } : {}),
        };
        const body =
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
          `--${boundary}\r\nContent-Type: ${data.mimeType || "text/plain"}\r\n\r\n${render(data.content)}\r\n--${boundary}--`;
        const { data: file } = await httpRequest(
          "https://www.googleapis.com/upload/drive/v3/files",
          {
            method: "POST",
            headers: {
              ...headers,
              "Content-Type": `multipart/related; boundary=${boundary}`,
            },
            query: { uploadType: "multipart", fields: "id,name,webViewLink" },
            body,
          },
        );
        return { output: file };
      }
      case "download": {
        requireFields("Google Drive", data, { fileId: "File id" });
        const { data: content } = await httpRequest(
          `${API}/${encodeURIComponent(render(data.fileId))}`,
          {
            headers,
            query: { alt: "media" },
            responseType: "text",
          },
        );
        return { output: { content } };
      }
      case "createFolder": {
        requireFields("Google Drive", data, { folderName: "Folder name" });
        const { data: folder } = await httpRequest(API, {
          method: "POST",
          headers,
          query: { fields: "id,name,webViewLink" },
          json: {
            name: render(data.folderName),
            mimeType: "application/vnd.google-apps.folder",
            ...(parent ? { parents: parent } : {}),
          },
        });
        return { output: folder };
      }
      case "delete": {
        requireFields("Google Drive", data, { fileId: "File id" });
        const id = render(data.fileId);
        await httpRequest(`${API}/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers,
        });
        return { output: { deleted: true, id } };
      }
      default: {
        const clauses = [
          data.query ? `(${render(data.query)})` : "",
          parent ? `'${parent[0]}' in parents` : "",
        ].filter(Boolean);
        const { data: res } = await httpRequest(API, {
          headers,
          query: {
            pageSize: "50",
            fields: "files(id,name,mimeType,webViewLink)",
            ...(clauses.length ? { q: clauses.join(" and ") } : {}),
          },
        });
        const files = ((res as { files?: DriveFile[] }).files ??
          []) as DriveFile[];
        return { output: { files, count: files.length } };
      }
    }
  },
});
