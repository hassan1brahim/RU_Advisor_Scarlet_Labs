/** A paginated response returned by an AtlasRU list endpoint. */
export interface AtlasPage<TItem> {
  data: TItem[];
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}

/** The small degree record returned by AtlasRU's degree-search endpoint. */
export interface AtlasDegreeSummary {
  id: number;
  name: string;
  code: string | null;
  start_term: string | null;
  total_credits: number | null;
  source: string | null;
}

export interface AtlasDegree extends AtlasDegreeSummary {
  last_updated: string;
  // A value exists, but RU Advisor does not currently try to understand its real shape.
  // Code must inspect or validate it before reading fields from it.
  requirements: unknown;
  program_rules: unknown[];
  reusability: unknown | null;
}

/** One degree requirement that explicitly mentions a particular course. */
export interface AtlasDegreeCourseMatch {
  degree_id: number;
  degree_name: string;
  requirement_id: string;
}
