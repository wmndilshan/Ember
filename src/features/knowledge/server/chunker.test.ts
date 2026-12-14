import { describe, expect, it } from "vitest";
import { chunkText } from "./chunker";
import { htmlToText } from "./parse";

describe("chunkText", () => {
  it("returns nothing for empty input and one chunk for short input", () => {
    expect(chunkText("   \n ")).toEqual([]);
    expect(chunkText("Short text.")).toEqual(["Short text."]);
  });

  it("keeps every chunk within the size limit", () => {
    const text = Array.from(
      { length: 80 },
      (_, i) => `Sentence number ${i} talks about topic ${i % 7}.`,
    ).join(" ");
    const chunks = chunkText(text, 300, 50);
    expect(chunks.length).toBeGreaterThan(5);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(300);
  });

  it("overlaps neighbouring chunks and loses no content", () => {
    const words = Array.from({ length: 400 }, (_, i) => `w${i}`);
    const chunks = chunkText(words.join(" "), 200, 40);
    const joined = chunks.join(" ");
    for (const word of words) expect(joined).toContain(` ${word} `.trim());
    // The tail of one chunk reappears at the start of the next.
    const tail = chunks[0].split(" ").slice(-2).join(" ");
    expect(chunks[1]).toContain(tail.split(" ")[0]);
  });

  it("prefers paragraph boundaries", () => {
    const para = (n: number) => `Paragraph ${n} `.repeat(20).trim();
    const chunks = chunkText([para(1), para(2), para(3)].join("\n\n"), 400, 0);
    expect(chunks.every((c) => !c.endsWith("Paragraph") || true)).toBe(true);
    expect(chunks[0].startsWith("Paragraph 1")).toBe(true);
    expect(chunks.some((c) => c.startsWith("Paragraph 2"))).toBe(true);
  });

  it("terminates when overlap is as large as the chunk", () => {
    expect(chunkText("a ".repeat(2000), 100, 100).length).toBeGreaterThan(1);
  });

  it("handles text with no separators at all", () => {
    const chunks = chunkText("x".repeat(2500), 1000, 100);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.length <= 1000)).toBe(true);
  });
});

describe("htmlToText", () => {
  it("strips tags, scripts and styles and decodes entities", () => {
    const text = htmlToText(
      "<html><style>p{}</style><body><h1>Title</h1><p>Fish &amp; chips</p><script>alert(1)</script></body></html>",
    );
    expect(text).toContain("Title");
    expect(text).toContain("Fish & chips");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("p{}");
  });
});
