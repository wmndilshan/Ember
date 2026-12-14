/**
 * Split text into overlapping chunks, preferring paragraph, then line, then sentence, then word
 * boundaries so chunks stay readable. `size` and `overlap` are measured in characters.
 */
export const chunkText = (
  text: string,
  size = 1000,
  overlap = 150,
): string[] => {
  const clean = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];

  const overlapSize = Math.max(0, Math.min(overlap, Math.floor(size / 2)));
  const separators = ["\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " "];
  const chunks: string[] = [];

  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);

    if (end < clean.length) {
      // Cut at the last natural boundary in the back half of the window.
      const window = clean.slice(start, end);
      const floor = Math.floor(size / 2);
      for (const separator of separators) {
        const at = window.lastIndexOf(separator);
        if (at >= floor) {
          end = start + at + separator.length;
          break;
        }
      }
    }

    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    // Always advance, even when overlap is as large as the chunk.
    start = Math.max(end - overlapSize, start + 1);
  }
  return chunks;
};
