import { isGraphInterrupt } from "@langchain/langgraph";

/** Rethrow LangGraph interrupt errors so HITL can pause the graph. */
export function rethrowIfInterrupt(err: unknown): void {
  if (isGraphInterrupt(err)) {
    throw err;
  }
}
