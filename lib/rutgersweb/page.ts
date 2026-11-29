// Reads one public Rutgers web page as plain text. Only *.rutgers.edu over https, every redirect re-checked.

import { clean } from "@/lib/websearch/normalize";

export const MAX_PAGE_CHARS = 6000;
export const MAX_LINKS = 15;
const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 6 * 3600 * 1000;

export type PageStatus = "ok" | "not_allowed" | "not_found" | "not_readable" | "error";

export interface RutgersPage {
  status: PageStatus;
  url: string;
  title: string;
  text: string;
  truncated: boolean;
  links: { text: string; url: string }[];
  message: string;
}

/** The https URL to fetch, or null if it isn't a public Rutgers page we may read. */
export function allowedUrl(raw: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim(), base);
  } catch {
    return null;
  }
  if (url.protocol === "http:") url.protocol = "https:"; // same page, encrypted
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "rutgers.edu" && !host.endsWith(".rutgers.edu")) return null;
  url.hash = "";
  return url;
}

const ENTITY: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: "..." };

function decode(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " ";
    }
    return ENTITY[e.toLowerCase()] ?? m;
  });
}

/** Main text, title and Rutgers links of an HTML page. */
export function extractPage(html: string, pageUrl: string) {
  const title = clean(decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""));
  // Prefer the page's main content; fall back to the body.
  let body = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
  body = body.replace(/<(script|style|noscript|svg|nav|header|footer|form|iframe|template)\b[\s\S]*?<\/\1>/gi, " ");

  const links: { text: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const m of body.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = allowedUrl(decode(m[1]), pageUrl);
    const text = clean(decode(m[2]));
    if (!url || !text || seen.has(url.href) || url.href === pageUrl) continue;
    seen.add(url.href);
    links.push({ text: text.slice(0, 80), url: url.href });
    if (links.length >= MAX_LINKS) break;
  }

  const text = decode(
    body
      .replace(/<h([1-6])[^>]*>/gi, "\n## ")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/li|\/section)[^>]*>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " | ")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .filter((line) => line && line !== "-" && line !== "##" && line !== "|")
    .join("\n");

  return { title, text, links };
}

function fail(status: PageStatus, url: string, message: string): RutgersPage {
  return { status, url, title: "", text: "", truncated: false, links: [], message };
}

const g = globalThis as unknown as { __rutgersPageCache?: Map<string, { at: number; page: RutgersPage }> };
const cache = (g.__rutgersPageCache ??= new Map());

export function __resetPageCache() {
  cache.clear();
}

/** Fetches and extracts one page. Never throws. */
export async function readRutgersPage(rawUrl: string, fetchImpl: typeof fetch = fetch): Promise<RutgersPage> {
  let url = allowedUrl(rawUrl);
  if (!url) return fail("not_allowed", rawUrl, "Only public https pages on rutgers.edu can be read.");

  const hit = cache.get(url.href);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.page;

  let response: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      response = await fetchImpl(url.href, {
        redirect: "manual",
        headers: { "User-Agent": "RU-Advisor/0.1 (student project)", Accept: "text/html,text/plain" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return fail("error", url.href, "The page didn't respond.");
    }
    if (response.status < 300 || response.status >= 400) break;
    // Each redirect must stay on Rutgers, or we stop.
    const next = allowedUrl(response.headers.get("location") ?? "", url.href);
    if (!next) return fail("not_allowed", url.href, "The page redirects off rutgers.edu.");
    url = next;
    response = null;
  }

  if (!response) return fail("error", url.href, "Too many redirects.");
  if (response.status === 404 || response.status === 410) return fail("not_found", url.href, "Page not found.");
  if (response.status === 401 || response.status === 403) {
    return fail("not_readable", url.href, "This page needs a Rutgers login or blocks automated reading. Try another page or give the student the link.");
  }
  if (!response.ok) return fail("error", url.href, `The page returned HTTP ${response.status}.`);

  const type = response.headers.get("content-type") ?? "";
  if (!/text\/html|text\/plain|application\/xhtml/i.test(type)) {
    return fail("not_readable", url.href, "Not a web page (for example a PDF), so it can't be read here.");
  }
  if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return fail("not_readable", url.href, "The page is too large to read.");
  }

  const raw = (await response.text()).slice(0, MAX_BYTES);
  const { title, text, links } = /html/i.test(type)
    ? extractPage(raw, url.href)
    : { title: "", text: raw, links: [] };
  if (!text) return fail("not_readable", url.href, "The page has no readable text.");

  const page: RutgersPage = {
    status: "ok",
    url: url.href,
    title: title || url.hostname,
    text: text.slice(0, MAX_PAGE_CHARS),
    truncated: text.length > MAX_PAGE_CHARS,
    links,
    message: "",
  };
  cache.set(url.href, { at: Date.now(), page });
  return page;
}
