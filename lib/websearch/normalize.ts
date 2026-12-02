import type { SourceType, WebResult } from "./types";

export const MAX_RESULTS = 5;
export const MAX_EXCERPT = 300;
export const MAX_TITLE = 150;
export const MIN_REDDIT_EXCERPT = 60;

const STOPWORDS = new Set([
  "the", "and", "for", "how", "what", "when", "where", "who", "why", "does",
  "can", "are", "was", "with", "that", "this", "from", "about", "have", "has",
  "any", "you", "your", "get", "there", "their", "which", "would", "should",
  "rutgers",
]);

// Words that describe the request, not the professor's name.
const RATING_WORDS = new Set([
  "professor", "prof", "ratings", "rating", "rate", "reviews", "review",
  "teacher", "instructor", "students", "student", "say", "think",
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
  if (item.sourceType === "rmp_ratings") {
    // A professor page must be a Rutgers page and match every name word in its title,
    // so a different person or a different school is never reported as a match.
    const title = item.title.toLowerCase();
    const nameTerms = terms.filter((t) => !RATING_WORDS.has(t));
    return title.includes("rutgers") && nameTerms.every((t) => title.includes(t));
  }
  const text = `${item.title} ${item.excerpt}`.toLowerCase();
  return terms.some((t) => text.includes(t));
}

// Drops blank, removed or very short Reddit posts. Other sources are not filtered.
// (The provider gives no comment count, so this checks the post has real content.)
export function isSubstantive(item: WebResult): boolean {
  if (item.sourceType !== "reddit_community") return true;
  const body = item.excerpt.trim();
  if (body.length < MIN_REDDIT_EXCERPT) return false;
  if (body.toLowerCase() === item.title.trim().toLowerCase()) return false;
  return true;
}

// ---------------------------------------------------------------- recency
const TWO_YEARS_MS = 2 * 365 * 24 * 3600 * 1000;
const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};
const TERM_START_MONTH: Record<string, number> = {
  spring: 0, summer: 5, fall: 8, winter: 11,
};

/**
 * Start of the term that is `termsBack` Fall/Spring terms before the current one.
 * Fall = Sep-Dec, Spring = Jan-May (Summer counts with Spring).
 * Example: Nov 2026 (Fall 2026), 4 back -> Sep 1, 2024.
 */
export function currentTermCutoff(now: number = Date.now(), termsBack = 4): number {
  const d = new Date(now);
  const termIndex = d.getUTCFullYear() * 2 + (d.getUTCMonth() >= 8 ? 1 : 0);
  const cutoff = termIndex - termsBack;
  const year = Math.floor(cutoff / 2);
  return Date.UTC(year, cutoff % 2 === 1 ? 8 : 0, 1);
}

/** Latest date mentioned in a text (ISO dates, "Nov 12th, 2025", "Fall 2024"). NaN if none. */
export function lastMentionedDate(text: string): number {
  let latest = NaN;
  const keep = (t: number) => {
    if (Number.isFinite(t) && (Number.isNaN(latest) || t > latest)) latest = t;
  };
  for (const m of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) {
    keep(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  }
  for (const m of text.matchAll(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/gi,
  )) {
    keep(Date.UTC(+m[3], MONTHS[m[1].toLowerCase()], +m[2]));
  }
  for (const m of text.matchAll(/\b(spring|summer|fall|winter)\s+(20\d{2})\b/gi)) {
    keep(Date.UTC(+m[2], TERM_START_MONTH[m[1].toLowerCase()], 1));
  }
  return latest;
}

function itemTime(r: WebResult): number {
  const published = r.published ? Date.parse(r.published) : NaN;
  if (Number.isFinite(published)) return published;
  if (r.sourceType === "rmp_ratings") return lastMentionedDate(`${r.title} ${r.excerpt}`);
  return NaN;
}

/**
 * Moves stale results behind fresher ones (stable). Stale means older than 2 years,
 * or, for Rate My Professors, older than the last 4 Fall/Spring terms.
 * Results with no usable date keep their place.
 */
export function rankByFreshness(items: WebResult[], now: number = Date.now()): WebResult[] {
  const fresh: WebResult[] = [];
  const stale: WebResult[] = [];
  for (const r of items) {
    const t = itemTime(r);
    const cutoff = r.sourceType === "rmp_ratings" ? currentTermCutoff(now) : now - TWO_YEARS_MS;
    (Number.isFinite(t) && t < cutoff ? stale : fresh).push(r);
  }
  return [...fresh, ...stale];
}