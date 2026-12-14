import { generateText } from "ai";
import {
  formatSources,
  searchKnowledge,
} from "@/features/knowledge/server/search";
import { AI_HANDLES, connectedSubNodes } from "../../_shared/ai-graph";
import {
  createExecutor,
  createHelpers,
  fail,
  requireFields,
} from "../../_shared/executor";
import { buildModelRuntime } from "../subnodes/registry";

export const executor = createExecutor<{
  knowledgeBaseId?: string;
  question?: string;
  topK?: string | number;
  minScore?: string | number;
  systemMessage?: string;
  noAnswerReply?: string;
}>({
  name: "knowledge-qa",
  defaultVariable: "answer",
  run: async ({ data, userId, workflowId, graph, context, nodeId, render }) => {
    requireFields("Knowledge Q&A", data, {
      knowledgeBaseId: "Knowledge base",
      question: "Question",
    });
    const question = render(data.question).trim();
    if (!question) fail("Knowledge Q&A: the question is empty.");

    const [modelNode] = connectedSubNodes(graph, nodeId, AI_HANDLES.model);
    if (!modelNode)
      fail("Knowledge Q&A: connect a chat model to the Model input.");
    const model = await buildModelRuntime(modelNode.type, {
      ...(await createHelpers({
        name: modelNode.type,
        data: modelNode.data,
        userId,
        context,
      })),
      data: modelNode.data,
      nodeId: modelNode.id,
      userId,
      workflowId,
      context,
      graph,
    });

    const hits = await searchKnowledge({
      userId,
      knowledgeBaseId: data.knowledgeBaseId as string,
      query: question,
      topK: Math.min(Number(data.topK) || 4, 12),
      minScore:
        data.minScore === "" || data.minScore === undefined
          ? 0
          : Number(data.minScore) || 0,
    });
    const sources = hits.map((h) => ({
      source: h.documentName,
      text: h.content,
      score: Number(h.score.toFixed(3)),
    }));

    if (!hits.length) {
      return {
        output: {
          text:
            data.noAnswerReply ||
            "I couldn't find anything about that in the knowledge base.",
          sources: [],
        },
      };
    }

    const { text, usage } = await generateText({
      model: model.model,
      system:
        render(data.systemMessage) ||
        "Answer the question using only the numbered sources.",
      prompt: `Sources:\n${formatSources(hits)}\n\nQuestion: ${question}`,
      ...(model.temperature !== undefined
        ? { temperature: model.temperature }
        : {}),
      ...(model.maxOutputTokens
        ? { maxOutputTokens: model.maxOutputTokens }
        : {}),
    });
    return {
      output: {
        text,
        sources,
        usage: { totalTokens: usage?.totalTokens ?? 0 },
      },
    };
  },
});
