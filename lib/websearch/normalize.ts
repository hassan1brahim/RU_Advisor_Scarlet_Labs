import type { SourceType, WebResult } from "./types";

export const MAX_RESULTS = 5;
export const MAX_EXCERPT = 300;
export const MAX_TITLE = 150;

const STOPWORDS = new Set([
  "the", "and", "for", "how", "what", "when", "where", "who", "why", "does",
  "can", "are", "was", "with", "that", "this", "from", "about", "have", "has",
  "any", "you", "your", "get", "there", "their", "which", "would", "should",
  "rutgers",
]);

const ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ",
};

export function clean(s: unknown): string {
  let t = typeof s === "string" ? s : "";
  t = t.replace(/<[^>]+>/g, "");
  t = t.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
  // eslint-disable-next-line no-control-regex
  t = t.replace(/[\x00-\x1f\x7f]/g, " ");
  return t.split(/\s+/).filter(Boolean).join(" ");
}

export function clip(s: string, n: number = MAX_EXCERPT): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

export function classify(domain: string): { sourceType: SourceType; caveat: string } {
  if (domain === "reddit.com" || domain.endsWith(".reddit.com")) {
    return {
      sourceType: "reddit_community",
      caveat: "Student/community discussion, not official Rutgers policy.",
    };
  }
  if (domain === "ratemyprofessors.com" || domain.endsWith(".ratemyprofessors.com")) {
    return {
      sourceType: "rmp_ratings",
      caveat: "Individual student ratings on Rate My Professors, not official Rutgers evaluations.",
    };
  }
  if (domain === "rutgers.edu" || domain.endsWith(".rutgers.edu")) {
    return {
      sourceType: "rutgers_official",
      caveat: "Rutgers website; confirm details with the relevant office.",
    };
  }
  return {
    sourceType: "other_web",
    caveat: "Third-party website; not an official Rutgers source.",
  };
}

export function normalize(raw: Record<string, unknown>): WebResult | null {
  const url = raw.url;
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return null;
  let domain: string;
  try {
    domain = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  const { sourceType, caveat } = classify(domain);
  return {
    title: clip(clean(raw.title), MAX_TITLE),
    url, // never modified
    sourceType,
    domain,
    published: typeof raw.published_date === "string" ? raw.published_date : null,
    excerpt: clip(clean(raw.content)),
    caveat,
  };
}

export function dedupe(items: WebResult[]): WebResult[] {
  const seen = new Set<string>();
  const out: WebResult[] = [];
  for (const r of items) {
    const key = r.url.split("#")[0].replace(/\/+$/, "").toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(r);
    }
  }
  return out;
}

export function queryTerms(query: string): string[] {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

export function isRelevant(item: WebResult, terms: string[]): boolean {
  if (terms.length === 0) return true;
  const text = `${item.title} ${item.excerpt}`.toLowerCase();
  return terms.some((t) => text.includes(t));
}

// Results older than two years go behind newer ones; undated results keep their place.
export function rankByFreshness(items: WebResult[], now: number = Date.now()): WebResult[] {
  const TWO_YEARS_MS = 2 * 365 * 24 * 3600 * 1000;
  const fresh: WebResult[] = [];
  const stale: WebResult[] = [];
  for (const r of items) {
    const t = r.published ? Date.parse(r.published) : NaN;
    (Number.isFinite(t) && now - t > TWO_YEARS_MS ? stale : fresh).push(r);
  }
  return [...fresh, ...stale];
}