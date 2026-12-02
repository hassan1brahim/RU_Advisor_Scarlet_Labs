export type SourceFilter = "reddit" | "rutgers" | "ratings" | "both" | "any";
export type SourceType =
  | "reddit_community"
  | "rutgers_official"
  | "rmp_ratings"
  | "other_web";
export type WebSearchStatus =
  | "ok"
  | "no_results"
  | "provider_error"
  | "rate_limited"
  | "restricted";

export interface WebResult {
  title: string;
  url: string; // provider's original URL, never rewritten
  sourceType: SourceType;
  domain: string;
  published: string | null;
  excerpt: string; // bounded length, HTML stripped
  caveat: string; // human-readable authority label
}

export interface WebSearchResponse {
  status: WebSearchStatus;
  query: string;
  results: WebResult[];
  message: string; // explains any limitation; empty on success
  notice: string; // untrusted-content reminder for the model
}