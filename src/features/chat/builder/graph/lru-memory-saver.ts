import { MemorySaver } from "@langchain/langgraph";

/**
 * Factory for a process-local MemorySaver that drops oldest threads when the
 * active set grows too large. Avoids unbounded RSS from long builder sessions.
 */
export function createBoundedMemorySaver(maxThreads = 24): MemorySaver {
  const saver = new MemorySaver();
  const order: string[] = [];
  const limit = Math.max(4, maxThreads);

  const touch = (threadId: string) => {
    if (!threadId) return;
    const idx = order.indexOf(threadId);
    if (idx >= 0) order.splice(idx, 1);
    order.push(threadId);
    while (order.length > limit) {
      const evict = order.shift();
      if (evict) evictThread(saver, evict);
    }
  };

  const originalPut = saver.put.bind(saver);
  const originalGetTuple = saver.getTuple.bind(saver);

  saver.put = (async (config, checkpoint, metadata, ...rest: unknown[]) => {
    touch(String(config?.configurable?.thread_id ?? ""));
    return (originalPut as (...args: unknown[]) => unknown)(
      config,
      checkpoint,
      metadata,
      ...rest,
    );
  }) as typeof saver.put;

  saver.getTuple = (async (config, ...rest: unknown[]) => {
    touch(String(config?.configurable?.thread_id ?? ""));
    return (originalGetTuple as (...args: unknown[]) => unknown)(config, ...rest);
  }) as typeof saver.getTuple;

  return saver;
}

function evictThread(saver: MemorySaver, threadId: string) {
  const storage = saver.storage as Record<string, unknown>;
  const writes = saver.writes as Record<string, unknown>;
  for (const key of Object.keys(storage)) {
    if (key.includes(threadId)) delete storage[key];
  }
  for (const key of Object.keys(writes)) {
    if (key.includes(threadId)) delete writes[key];
  }
}
