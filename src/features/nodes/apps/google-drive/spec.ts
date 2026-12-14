import { CredentialType, NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.GOOGLE_DRIVE,
  group: "Apps",
  kind: "action",
  label: "Google Drive",
  description: "List, upload, download, create folders, delete",
  icon: "/logos/googledrive.svg",
  defaultVariable: "drive",
  fields: [
    variableNameField("drive"),
    {
      name: "credentialId",
      label: "Service account",
      type: "credential",
      credentialType: CredentialType.GOOGLE_SERVICE_ACCOUNT,
      required: true,
      description:
        "Share the folder/files with the service account's client_email.",
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      required: true,
      defaultValue: "list",
      options: [
        { label: "List files", value: "list" },
        { label: "Upload text file", value: "upload" },
        { label: "Download file content (text)", value: "download" },
        { label: "Create folder", value: "createFolder" },
        { label: "Delete file / folder", value: "delete" },
      ],
    },
    {
      name: "query",
      label: "Search query (optional)",
      type: "text",
      placeholder: "name contains 'report' and trashed = false",
      showWhen: { field: "operation", in: ["list"] },
    },
    {
      name: "fileId",
      label: "File id",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["download", "delete"] },
    },
    {
      name: "fileName",
      label: "File name",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["upload"] },
    },
    {
      name: "folderName",
      label: "Folder name",
      type: "text",
      required: true,
      showWhen: { field: "operation", in: ["createFolder"] },
    },
    {
      name: "content",
      label: "Content",
      type: "textarea",
      rows: 5,
      showWhen: { field: "operation", in: ["upload"] },
    },
    {
      name: "mimeType",
      label: "MIME type",
      type: "text",
      defaultValue: "text/plain",
      showWhen: { field: "operation", in: ["upload"] },
    },
    {
      name: "folderId",
      label: "Parent folder id (optional)",
      type: "text",
      showWhen: { field: "operation", in: ["upload", "createFolder", "list"] },
    },
  ],
  summary: (d) => (d.operation ? String(d.operation) : "list"),
  variables: [
    { expr: "{{json drive.files}}", description: "Files found (list)" },
    { expr: "{{drive.id}}", description: "Id of the created file/folder" },
    { expr: "{{drive.content}}", description: "File text (download)" },
  ],
};
