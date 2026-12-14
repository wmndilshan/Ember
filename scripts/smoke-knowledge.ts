/**
 * Real-database check of the pgvector path (no embedding API needed):
 * stores chunks with deterministic vectors, searches by cosine similarity, and checks scoping + cascade.
 *   npx tsx --conditions=react-server scripts/smoke-knowledge.ts
 */
import { insertChunks, searchChunks } from "@/features/knowledge/server/vector";
import prisma from "@/lib/db";

const ok = (condition: unknown, message: string) => {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`ok  ${message}`);
};

/** Unit-ish vectors on distinct axes so similarity is easy to reason about. */
const axis = (i: number, dims = 8) =>
  Array.from({ length: dims }, (_, j) => (i === j ? 1 : 0));

async function main() {
  const ext = await prisma.$queryRaw<
    { extname: string }[]
  >`SELECT extname FROM pg_extension WHERE extname = 'vector'`;
  ok(ext.length === 1, "pgvector extension is installed");

  const stamp = Date.now();
  const [alice, bob] = await Promise.all(
    ["alice", "bob"].map((n) =>
      prisma.user.create({
        data: {
          id: `kb-${n}-${stamp}`,
          name: n,
          email: `${n}-${stamp}@example.test`,
        },
      }),
    ),
  );

  try {
    const make = (userId: string, name: string) =>
      prisma.knowledgeBase.create({
        data: {
          userId,
          name,
          embeddingProvider: "openai",
          embeddingModel: "text-embedding-3-small",
          dimensions: 8,
        },
      });
    const kb = await make(alice.id, "Alice KB");
    const otherKb = await make(bob.id, "Bob KB");
    const doc = await prisma.knowledgeDocument.create({
      data: { knowledgeBaseId: kb.id, name: "guide.md", sourceType: "text" },
    });
    const bobDoc = await prisma.knowledgeDocument.create({
      data: {
        knowledgeBaseId: otherKb.id,
        name: "secret.md",
        sourceType: "text",
      },
    });

    await insertChunks(kb.id, doc.id, [
      {
        ordinal: 0,
        content: "Refunds are issued within 14 days.",
        embedding: axis(0),
        metadata: { page: 1 },
      },
      {
        ordinal: 1,
        content: "Shipping takes 3 to 5 business days.",
        embedding: axis(1),
      },
      { ordinal: 2, content: "Contact support by email.", embedding: axis(2) },
    ]);
    await insertChunks(otherKb.id, bobDoc.id, [
      { ordinal: 0, content: "Bob's private notes.", embedding: axis(0) },
    ]);
    ok(
      (await prisma.knowledgeChunk.count({
        where: { knowledgeBaseId: kb.id },
      })) === 3,
      "chunks stored",
    );

    // A query close to axis 1 should rank "Shipping" first, with similarity near 1.
    const query = axis(1).map((v, i) => v + (i === 0 ? 0.1 : 0));
    const hits = await searchChunks(alice.id, kb.id, query, 3);
    ok(hits.length === 3, "search returns the requested number of hits");
    ok(
      hits[0].content.startsWith("Shipping") && hits[0].score > 0.99,
      `best hit is the closest chunk (score ${hits[0].score.toFixed(3)})`,
    );
    ok(
      hits[0].score > hits[1].score && hits[1].score >= hits[2].score,
      "hits are ordered by similarity",
    );
    ok(hits[0].documentName === "guide.md", "hits include the document name");
    ok(
      hits.find((h) => h.content.startsWith("Refunds"))?.metadata.page === 1,
      "metadata round-trips as JSON",
    );
    ok(
      (await searchChunks(alice.id, kb.id, query, 1)).length === 1,
      "topK limits results",
    );

    ok(
      (await searchChunks(bob.id, kb.id, query, 3)).length === 0,
      "another user cannot search this knowledge base",
    );
    ok(
      (await searchChunks(alice.id, otherKb.id, query, 3)).length === 0,
      "searching someone else's knowledge base returns nothing",
    );
    const bobHits = await searchChunks(bob.id, otherKb.id, axis(0), 5);
    ok(
      bobHits.length === 1 && bobHits[0].content.includes("Bob"),
      "a user only sees their own chunks",
    );

    await prisma.knowledgeDocument.delete({ where: { id: doc.id } });
    ok(
      (await prisma.knowledgeChunk.count({
        where: { knowledgeBaseId: kb.id },
      })) === 0,
      "deleting a document removes its chunks",
    );
    await prisma.knowledgeBase.delete({ where: { id: otherKb.id } });
    ok(
      (await prisma.knowledgeChunk.count({
        where: { knowledgeBaseId: otherKb.id },
      })) === 0,
      "deleting a knowledge base removes its chunks",
    );
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [alice.id, bob.id] } } });
    await prisma.$disconnect();
  }
  console.log("\nKNOWLEDGE SMOKE TEST PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
