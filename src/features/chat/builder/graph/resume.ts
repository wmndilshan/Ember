import type { WorkflowBuilderState } from "./state";

export interface WorkflowResumeDecision {
  decisions: { type: string; feedback?: string }[];
}

export function resumeDecisionFrom(state: WorkflowBuilderState): WorkflowResumeDecision | undefined {
  if (state.humanDecision !== true) return undefined;

  const type = state.resumePayload?.type ?? "approve";
  const feedback = state.resumePayload?.feedback;

  return {
    decisions: [{ type, feedback }],
  };
}

