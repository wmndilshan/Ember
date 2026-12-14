import type { NodeType } from "@/generated/prisma";

export interface WorkflowHitlAction {
  id: string;
  interruptId?: string;
  toolName: string;
  toolDescription: string;
  summary: string;
  args?: Record<string, unknown>;
  details?: {
    addedNodes?: Array<{ type: NodeType | string; name: string; id?: string }>;
    removedNodes?: Array<{ id: string; name?: string; type?: string }>;
    connectedEdges?: Array<{ from: string; to: string; fromOutput?: string; toInput?: string }>;
    cleared?: boolean;
    count?: number;
    description?: string;
  };
}

export interface WorkflowChatMessage {
  id: string;
  workflowId: string;
  threadId: string;
  role: "user" | "assistant" | "system";
  content: string;
  thinking?: string;
  createdAt: string;
  hitl?: {
    status: boolean;
    resolved?: boolean;
    decision?: "approved" | "rejected";
    action?: WorkflowHitlAction;
  };
}

export interface WorkflowChatThread {
  id: string;
  workflowId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessage?: string;
}

export interface ResumeDecision {
  type: "approve" | "reject";
  feedback?: string;
}

export interface WorkflowGeneratedNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  data?: Record<string, unknown>;
}

export interface WorkflowGeneratedEdge {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
}

export interface WorkflowPlan {
  name?: string;
  description: string;
  nodes: WorkflowGeneratedNode[];
  edges: WorkflowGeneratedEdge[];
}

