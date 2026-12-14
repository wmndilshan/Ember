import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type {
  WorkflowChatMessage,
  WorkflowChatThread,
} from "../types";

/**
 * Storage interface designed for local folder persistence first,
 * with an easy drop-in migration path to a database (Prisma / MongoDB / Redis) later.
 */
export interface WorkflowChatStorage {
  saveMessages(
    workflowId: string,
    threadId: string,
    messages: WorkflowChatMessage[],
  ): Promise<void>;
  getHistory(
    workflowId: string,
    threadId: string,
  ): Promise<WorkflowChatMessage[]>;
  listThreads(workflowId: string): Promise<WorkflowChatThread[]>;
  updateHitlDecision(
    workflowId: string,
    threadId: string,
    messageId: string,
    decision: "approved" | "rejected",
  ): Promise<void>;
  deleteThread(workflowId: string, threadId: string): Promise<void>;
}

const ROOT = process.cwd();
const STORAGE_BASE_DIR = path.resolve(ROOT, "data", "workflow-chats");

/**
 * Securely resolves a workflow and thread directory within the base storage directory,
 * preventing any directory traversal attacks.
 */
function getSecureFilePath(workflowId: string, threadId: string): string {
  const safeWorkflow = path.basename(workflowId.replace(/[^a-zA-Z0-9_-]/g, "_"));
  const safeThread = path.basename(threadId.replace(/[^a-zA-Z0-9_-]/g, "_"));

  const targetDir = path.resolve(STORAGE_BASE_DIR, safeWorkflow);
  const targetFile = path.resolve(targetDir, `${safeThread}.json`);

  if (!targetFile.startsWith(STORAGE_BASE_DIR + path.sep)) {
    throw new Error("Access denied: invalid file path traversal attempt.");
  }

  return targetFile;
}

function getSecureWorkflowDir(workflowId: string): string {
  const safeWorkflow = path.basename(workflowId.replace(/[^a-zA-Z0-9_-]/g, "_"));
  const targetDir = path.resolve(STORAGE_BASE_DIR, safeWorkflow);

  if (!targetDir.startsWith(STORAGE_BASE_DIR + path.sep) && targetDir !== STORAGE_BASE_DIR) {
    throw new Error("Access denied: invalid directory path traversal attempt.");
  }

  return targetDir;
}

export class LocalFileWorkflowChatStorage implements WorkflowChatStorage {
  private queue: Promise<unknown> = Promise.resolve();

  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async _read(workflowId: string, threadId: string): Promise<WorkflowChatMessage[]> {
    const filePath = getSecureFilePath(workflowId, threadId);
    try {
      const raw = await fsp.readFile(filePath, "utf-8");
      return JSON.parse(raw) as WorkflowChatMessage[];
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      console.error("[WorkflowChatStorage] Read error:", err);
      return [];
    }
  }

  private async _write(
    workflowId: string,
    threadId: string,
    history: WorkflowChatMessage[],
  ): Promise<void> {
    const filePath = getSecureFilePath(workflowId, threadId);
    const dirPath = path.dirname(filePath);

    await fsp.mkdir(dirPath, { recursive: true });

    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tempPath, JSON.stringify(history, null, 2), "utf-8");
    await fsp.rename(tempPath, filePath);
  }

  public async saveMessages(
    workflowId: string,
    threadId: string,
    newMessages: WorkflowChatMessage[],
  ): Promise<void> {
    return this.serialize(async () => {
      const existing = await this._read(workflowId, threadId);

      // Upsert by ID to preserve modifications like HITL updates
      const messageMap = new Map<string, WorkflowChatMessage>();
      for (const m of existing) {
        messageMap.set(m.id, m);
      }
      for (const m of newMessages) {
        messageMap.set(m.id, m);
      }

      const merged = Array.from(messageMap.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );

      await this._write(workflowId, threadId, merged);
    });
  }

  public async getHistory(
    workflowId: string,
    threadId: string,
  ): Promise<WorkflowChatMessage[]> {
    return this.serialize(async () => {
      return this._read(workflowId, threadId);
    });
  }

  public async listThreads(workflowId: string): Promise<WorkflowChatThread[]> {
    return this.serialize(async () => {
      const dirPath = getSecureWorkflowDir(workflowId);
      try {
        const files = await fsp.readdir(dirPath);
        const jsonFiles = files.filter((f) => f.endsWith(".json"));

        const threads: WorkflowChatThread[] = [];
        for (const file of jsonFiles) {
          const threadId = path.basename(file, ".json");
          const filePath = path.join(dirPath, file);
          try {
            const raw = await fsp.readFile(filePath, "utf-8");
            const messages = JSON.parse(raw) as WorkflowChatMessage[];
            if (messages.length > 0) {
              const firstUserMsg = messages.find((m) => m.role === "user");
              const lastMsg = messages[messages.length - 1];
              const title = firstUserMsg
                ? firstUserMsg.content.slice(0, 40) + (firstUserMsg.content.length > 40 ? "…" : "")
                : `Thread ${threadId.slice(-6)}`;

              threads.push({
                id: threadId,
                workflowId,
                title,
                createdAt: messages[0].createdAt,
                updatedAt: lastMsg.createdAt,
                messageCount: messages.length,
                lastMessage: lastMsg.content.slice(0, 80),
              });
            }
          } catch {
            // Ignore malformed files
          }
        }

        return threads.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") {
          return [];
        }
        return [];
      }
    });
  }

  public async updateHitlDecision(
    workflowId: string,
    threadId: string,
    messageId: string,
    decision: "approved" | "rejected",
  ): Promise<void> {
    return this.serialize(async () => {
      const messages = await this._read(workflowId, threadId);
      const target = messages.find((m) => m.id === messageId || m.hitl?.action?.id === messageId);
      if (target && target.hitl) {
        target.hitl.status = false;
        target.hitl.resolved = true;
        target.hitl.decision = decision;
        await this._write(workflowId, threadId, messages);
      }
    });
  }

  public async deleteThread(workflowId: string, threadId: string): Promise<void> {
    return this.serialize(async () => {
      const filePath = getSecureFilePath(workflowId, threadId);
      try {
        await fsp.unlink(filePath);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
          throw err;
        }
      }
    });
  }
}

/** Singleton instance for local folder chat storage */
export const workflowChatStorage = new LocalFileWorkflowChatStorage();
