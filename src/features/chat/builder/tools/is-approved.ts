/** Normalize HITL resume payloads into a boolean approval. */
export function isHitlApproved(decision: unknown): boolean {
  if (decision === "approve") return true;
  if (!decision || typeof decision !== "object") return false;
  const value = decision as {
    type?: string;
    decisions?: Array<{ type?: string }>;
  };
  return (
    value.type === "approve" || value.decisions?.[0]?.type === "approve"
  );
}
