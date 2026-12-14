import { chatRouter } from "@/features/chat/server/routers";
import { credentialsRouter } from "@/features/credentials/server/routers";
import { executionsRouter } from "@/features/executions/server/routers";
import { knowledgeRouter } from "@/features/knowledge/server/routers";
import { nodesRouter } from "@/features/nodes/server/routers";
import { workflowsRouter } from "@/features/workflows/server/routers";
import { createTRPCRouter } from "../init";

export const appRouter = createTRPCRouter({
  workflows: workflowsRouter,
  credentials: credentialsRouter,
  executions: executionsRouter,
  nodes: nodesRouter,
  knowledge: knowledgeRouter,
  chat: chatRouter,
});
// export type definition of API
export type AppRouter = typeof appRouter;
