import { encrypt } from "@/lib/encryption";

type Row = Record<string, any>;

/** Tiny in-memory stand-in for the Prisma calls the engine and executors make. */
export const store = {
  credentials: [] as Row[],
  workflows: new Map<
    string,
    { userId: string; nodes: Row[]; connections: Row[] }
  >(),
  steps: new Map<string, Row>(),
  messages: [] as Row[],
  knowledgeBases: [] as Row[],
  executions: new Map<string, Row>(),
};

export const resetDb = () => {
  store.credentials = [];
  store.workflows.clear();
  store.steps.clear();
  store.messages = [];
  store.knowledgeBases = [];
  store.executions.clear();
};

export const addCredential = (c: {
  id: string;
  userId: string;
  type: string;
  name: string;
  value: string;
}) => store.credentials.push({ ...c, value: encrypt(c.value) });

const matches = (row: Row, where: Row) =>
  Object.entries(where).every(([k, v]) => row[k] === v);

export const fakeDb = {
  credential: {
    findFirst: async ({ where }: { where: Row }) =>
      store.credentials.find((c) => matches(c, where)) ?? null,
    findMany: async ({ where }: { where: Row }) =>
      store.credentials.filter((c) => matches(c, where)),
  },
  workflow: {
    findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
      const wf = store.workflows.get(where.id);
      if (!wf) throw new Error("workflow not found");
      return wf;
    },
  },
  chatMessage: {
    findMany: async ({
      where,
      orderBy,
      take,
    }: {
      where: Row;
      orderBy?: { createdAt: "asc" | "desc" };
      take?: number;
    }) => {
      const rows = store.messages.filter((m) => matches(m, where));
      rows.sort((a, b) =>
        orderBy?.createdAt === "desc"
          ? b.createdAt - a.createdAt
          : a.createdAt - b.createdAt,
      );
      return rows
        .slice(0, take ?? rows.length)
        .map((m) => ({ role: m.role, content: m.content }));
    },
    createMany: async ({ data }: { data: Row[] }) => {
      for (const d of data)
        store.messages.push({ ...d, createdAt: d.createdAt.getTime() });
      return { count: data.length };
    },
    deleteMany: async ({ where }: { where: Row }) => {
      const before = store.messages.length;
      store.messages = store.messages.filter((m) => !matches(m, where));
      return { count: before - store.messages.length };
    },
  },
  knowledgeBase: {
    findFirst: async ({ where }: { where: Row }) =>
      store.knowledgeBases.find((k) => matches(k, where)) ?? null,
  },
  execution: {
    deleteMany: async ({ where }: { where: { completedAt: { lt: Date } } }) => {
      let count = 0;
      for (const [id, row] of store.executions) {
        if (row.completedAt && row.completedAt < where.completedAt.lt) {
          store.executions.delete(id);
          count++;
        }
      }
      return { count };
    },
    update: async ({ where, data }: { where: { id: string }; data: Row }) => {
      const row = { ...(store.executions.get(where.id) ?? {}), ...data };
      store.executions.set(where.id, row);
      return row;
    },
  },
  executionStep: {
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { executionId_nodeId: Row };
      create: Row;
      update: Row;
    }) => {
      const key = `${where.executionId_nodeId.executionId}:${where.executionId_nodeId.nodeId}`;
      const row = store.steps.has(key)
        ? { ...store.steps.get(key), ...update }
        : create;
      store.steps.set(key, row);
      return row;
    },
    update: async ({
      where,
      data,
    }: {
      where: { executionId_nodeId: Row };
      data: Row;
    }) => {
      const key = `${where.executionId_nodeId.executionId}:${where.executionId_nodeId.nodeId}`;
      const row = { ...store.steps.get(key), ...data };
      store.steps.set(key, row);
      return row;
    },
  },
};
