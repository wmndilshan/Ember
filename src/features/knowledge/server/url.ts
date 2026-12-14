import "server-only";
import { assertPublicHost } from "@/lib/net";

/** Fetch a public web page as text. Refuses non-HTTP(S) URLs and anything that resolves to a private address. */
export async function fetchPublicPage(
  rawUrl: string,
): Promise<{ title: string; text: string; html: boolean }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a valid URL, including https://");
  }
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only http and https URLs are supported.");

  try {
    await assertPublicHost(url.hostname);
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : "That address is not publicly reachable.",
    );
  }

  const response = await fetch(url, {
    signal: AbortSignal.timeout(15_000),
    headers: { "User-Agent": "EmberBot/1.0" },
    redirect: "follow",
  });
  if (!response.ok)
    throw new Error(`The page responded with HTTP ${response.status}.`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!/text\/|json|xml/.test(contentType))
    throw new Error(
      "Only text pages are supported. Upload PDFs and files directly.",
    );

  const body = (await response.text()).slice(0, 5_000_000);
  const title =
    /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1]?.trim() || url.hostname;
  return { title, text: body, html: contentType.includes("html") };
}
