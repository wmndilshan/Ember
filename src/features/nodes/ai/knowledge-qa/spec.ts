import { MessageSquareQuoteIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.KNOWLEDGE_QA,
  group: "AI",
  kind: "action",
  label: "Knowledge Q&A",
  description: "Answer a question using a knowledge base",
  icon: MessageSquareQuoteIcon,
  defaultVariable: "answer",
  inputs: [{ id: "ai_model", label: "Model", required: true }],
  fields: [
    variableNameField("answer"),
    {
      name: "knowledgeBaseId",
      label: "Knowledge base",
      type: "knowledge",
      required: true,
    },
    {
      name: "question",
      label: "Question",
      type: "textarea",
      rows: 3,
      required: true,
      defaultValue: "{{chat.text}}",
      placeholder: "{{chat.text}}",
    },
    {
      name: "topK",
      label: "Passages to use",
      type: "number",
      defaultValue: "4",
    },
    {
      name: "minScore",
      label: "Minimum similarity (0 to 1, optional)",
      type: "number",
      placeholder: "0.3",
      description: "Passages below this score are ignored.",
    },
    {
      name: "systemMessage",
      label: "Instructions",
      type: "textarea",
      rows: 4,
      defaultValue:
        "Answer the question using only the numbered sources. If the sources do not contain the answer, say that you don't know. Cite sources like [1].",
    },
    {
      name: "noAnswerReply",
      label: "Reply when nothing relevant is found",
      type: "text",
      defaultValue:
        "I couldn't find anything about that in the knowledge base.",
    },
  ],
  summary: (d) => (d.question ? String(d.question).slice(0, 50) : undefined),
  help: ["Connect a chat model to the Model input below the node."],
  variables: [
    { expr: "{{answer.text}}", description: "The answer" },
    {
      expr: "{{json answer.sources}}",
      description: "Passages that were used, with source names and scores",
    },
  ],
};
