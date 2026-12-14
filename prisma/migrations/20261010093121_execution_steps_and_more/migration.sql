-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED');

-- AlterEnum
ALTER TYPE "CredentialType" ADD VALUE 'SLACK';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NodeType" ADD VALUE 'WHATSAPP_TRIGGER';
ALTER TYPE "NodeType" ADD VALUE 'TELEGRAM_TRIGGER';

-- AlterTable
ALTER TABLE "Execution" ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'manual';

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "timezone" TEXT;

-- CreateTable
CREATE TABLE "ExecutionStep" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "nodeType" TEXT NOT NULL,
    "nodeName" TEXT NOT NULL,
    "status" "StepStatus" NOT NULL DEFAULT 'RUNNING',
    "error" TEXT,
    "output" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ExecutionStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExecutionStep_executionId_idx" ON "ExecutionStep"("executionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionStep_executionId_nodeId_key" ON "ExecutionStep"("executionId", "nodeId");

-- AddForeignKey
ALTER TABLE "ExecutionStep" ADD CONSTRAINT "ExecutionStep_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "Execution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
