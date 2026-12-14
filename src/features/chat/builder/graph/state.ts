import { Annotation, MessagesAnnotation } from "@langchain/langgraph";
import type { LLMConfig } from "../llm/LLM";

export interface ResumePayload {
  type?: "approve" | "reject";
  feedback?: string;
  [key: string]: unknown;
}

export const WorkflowBuilderStateAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
  workflowId: Annotation<string>(),
  userId: Annotation<string>(),
  providerConfig: Annotation<LLMConfig | null>(),
  humanDecision: Annotation<boolean>(),
  resumePayload: Annotation<ResumePayload | null>(),
});

export type WorkflowBuilderState = typeof WorkflowBuilderStateAnnotation.State;

