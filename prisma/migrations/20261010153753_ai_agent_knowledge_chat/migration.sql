-- pgvector is required for knowledge base embeddings.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CredentialType" ADD VALUE 'DEEPSEEK';
ALTER TYPE "CredentialType" ADD VALUE 'GROQ';
ALTER TYPE "CredentialType" ADD VALUE 'MISTRAL';
ALTER TYPE "CredentialType" ADD VALUE 'XAI';
ALTER TYPE "CredentialType" ADD VALUE 'OPENROUTER';
ALTER TYPE "CredentialType" ADD VALUE 'OLLAMA';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NodeType" ADD VALUE 'DEEPSEEK';
ALTER TYPE "NodeType" ADD VALUE 'GROQ';
ALTER TYPE "NodeType" ADD VALUE 'MISTRAL';
ALTER TYPE "NodeType" ADD VALUE 'XAI';
ALTER TYPE "NodeType" ADD VALUE 'OPENROUTER';
ALTER TYPE "NodeType" ADD VALUE 'OLLAMA';
ALTER TYPE "NodeType" ADD VALUE 'CHAT_TRIGGER';
ALTER TYPE "NodeType" ADD VALUE 'AI_AGENT';
ALTER TYPE "NodeType" ADD VALUE 'VECTOR_STORE';
ALTER TYPE "NodeType" ADD VALUE 'KNOWLEDGE_QA';
ALTER TYPE "NodeType" ADD VALUE 'LM_OPENAI';
ALTER TYPE "NodeType" ADD VALUE 'LM_ANTHROPIC';
ALTER TYPE "NodeType" ADD VALUE 'LM_GEMINI';
ALTER TYPE "NodeType" ADD VALUE 'LM_DEEPSEEK';
ALTER TYPE "NodeType" ADD VALUE 'LM_GROQ';
ALTER TYPE "NodeType" ADD VALUE 'LM_MISTRAL';
ALTER TYPE "NodeType" ADD VALUE 'LM_XAI';
ALTER TYPE "NodeType" ADD VALUE 'LM_OPENROUTER';
ALTER TYPE "NodeType" ADD VALUE 'LM_OLLAMA';
ALTER TYPE "NodeType" ADD VALUE 'MEMORY_CONVERSATION';
ALTER TYPE "NodeType" ADD VALUE 'EMB_OPENAI';
ALTER TYPE "NodeType" ADD VALUE 'EMB_GEMINI';
ALTER TYPE "NodeType" ADD VALUE 'EMB_MISTRAL';
ALTER TYPE "NodeType" ADD VALUE 'EMB_OLLAMA';
ALTER TYPE "NodeType" ADD VALUE 'TOOL_KNOWLEDGE';
ALTER TYPE "NodeType" ADD VALUE 'TOOL_HTTP';
ALTER TYPE "NodeType" ADD VALUE 'TOOL_CALCULATOR';
ALTER TYPE "NodeType" ADD VALUE 'TOOL_NODE';

-- CreateTable
CREATE TABLE "KnowledgeBase" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "userId" TEXT NOT NULL,
    "embeddingProvider" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    "embeddingCredentialId" TEXT,
    "dimensions" INTEGER,
    "chunkSize" INTEGER NOT NULL DEFAULT 1000,
    "chunkOverlap" INTEGER NOT NULL DEFAULT 150,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeBase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeDocument" (
    "id" TEXT NOT NULL,
    "knowledgeBaseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL DEFAULT 0,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "chunkCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeChunk" (
    "id" TEXT NOT NULL,
    "knowledgeBaseId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "embedding" vector,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnowledgeBase_userId_idx" ON "KnowledgeBase"("userId");

-- CreateIndex
CREATE INDEX "KnowledgeDocument_knowledgeBaseId_idx" ON "KnowledgeDocument"("knowledgeBaseId");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_knowledgeBaseId_idx" ON "KnowledgeChunk"("knowledgeBaseId");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_documentId_idx" ON "KnowledgeChunk"("documentId");

-- CreateIndex
CREATE INDEX "ChatMessage_workflowId_sessionId_createdAt_idx" ON "ChatMessage"("workflowId", "sessionId", "createdAt");

-- AddForeignKey
ALTER TABLE "KnowledgeBase" ADD CONSTRAINT "KnowledgeBase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_knowledgeBaseId_fkey" FOREIGN KEY ("knowledgeBaseId") REFERENCES "KnowledgeBase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_knowledgeBaseId_fkey" FOREIGN KEY ("knowledgeBaseId") REFERENCES "KnowledgeBase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "KnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
