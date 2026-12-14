import { DatabaseIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.VECTOR_STORE,
  group: "AI",
  kind: "action",
  label: "Vector Store",
  description: "Add text to a knowledge base or search it",
  icon: DatabaseIcon,
  defaultVariable: "vectorStore",
  fields: [
    variableNameField("vectorStore"),
    {
      name: "knowledgeBaseId",
      label: "Knowledge base",
      type: "knowledge",
      required: true,
    },
    {
      name: "operation",
      label: "Operation",
      type: "select",
      required: true,
      defaultValue: "search",
      options: [
        { label: "Search", value: "search" },
        { label: "Add text", value: "add" },
        { label: "Delete a document", value: "delete" },
      ],
    },
    {
      name: "query",
      label: "Search query",
      type: "textarea",
      rows: 2,
      required: true,
      placeholder: "{{chat.text}}",
      showWhen: { field: "operation", in: ["search"] },
    },
    {
      name: "topK",
      label: "Passages to return",
      type: "number",
      defaultValue: "4",
      showWhen: { field: "operation", in: ["search"] },
    },
    {
      name: "minScore",
      label: "Minimum similarity (0 to 1, optional)",
      type: "number",
      placeholder: "0.3",
      showWhen: { field: "operation", in: ["search"] },
    },
    {
      name: "documentName",
      label: "Document name",
      type: "text",
      required: true,
      placeholder: "Support ticket {{ticket.id}}",
      showWhen: { field: "operation", in: ["add"] },
    },
    {
      name: "content",
      label: "Text to add",
      type: "textarea",
      rows: 6,
      required: true,
      placeholder: "{{http.data}}",
      showWhen: { field: "operation", in: ["add"] },
    },
    {
      name: "documentId",
      label: "Document id",
      type: "text",
      required: true,
      placeholder: "{{vectorStore.documentId}}",
      showWhen: { field: "operation", in: ["delete"] },
    },
  ],
  summary: (d) => (d.operation ? String(d.operation) : undefined),
  variables: [
    {
      expr: "{{json vectorStore.results}}",
      description: "Matching passages with source and score (search)",
    },
    {
      expr: "{{vectorStore.context}}",
      description:
        "The passages as one text block, ready for a prompt (search)",
    },
    {
      expr: "{{vectorStore.documentId}}",
      description: "Id of the document that was added",
    },
  ],
};
