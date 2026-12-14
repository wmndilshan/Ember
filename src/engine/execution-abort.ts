/**
 * In-process abort registry for inline execution mode.
 * Cancel marks the DB failed and aborts the controller so the run loop can stop.
 */
const controllers = new Map<string, AbortController>();

export function registerExecutionAbort(executionId: string): AbortSignal {
  const existing = controllers.get(executionId);
  if (existing) return existing.signal;

  const controller = new AbortController();
  controllers.set(executionId, controller);
  return controller.signal;
}

export function abortExecution(executionId: string): boolean {
  const controller = controllers.get(executionId);
  if (!controller) return false;
  controller.abort();
  return true;
}

export function clearExecutionAbort(executionId: string): void {
  controllers.delete(executionId);
}

export function isExecutionAborted(executionId: string): boolean {
  return Boolean(controllers.get(executionId)?.signal.aborted);
}

export class ExecutionCancelledError extends Error {
  constructor() {
    super("Cancelled by user");
    this.name = "ExecutionCancelledError";
  }
}
