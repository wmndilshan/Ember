import "server-only";

export const SUPPORTED_EXTENSIONS = [
  "txt",
  "md",
  "markdown",
  "csv",
  "json",
  "html",
  "htm",
  "pdf",
  "log",
  "xml",
  "yaml",
  "yml",
];
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const decodeEntities = (text: string) =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** Visible text of an HTML document (scripts, styles and tags removed). */
export const htmlToText = (html: string) =>
  decodeEntities(
    html
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

export const extensionOf = (name: string) =>
  name.split(".").pop()?.toLowerCase() ?? "";

/** Extract plain text from an uploaded file. Throws a user-readable error for unsupported or empty files. */
export async function extractText(
  name: string,
  bytes: Uint8Array,
): Promise<string> {
  const ext = extensionOf(name);
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `.${ext || "?"} files are not supported. Use ${SUPPORTED_EXTENSIONS.slice(0, 8).join(", ")} or PDF.`,
    );
  }

  let text: string;
  if (ext === "pdf") {
    const { extractText: extractPdf, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const result = await extractPdf(pdf, { mergePages: true });
    text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
  } else {
    text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (ext === "html" || ext === "htm") text = htmlToText(text);
    if (ext === "json") {
      try {
        text = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* keep the raw text */
      }
    }
  }

  text = text.split("\u0000").join("").trim();
  if (!text) throw new Error("No readable text was found in this file.");
  return text;
}
