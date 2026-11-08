export interface SocTerm {
  year: number;
  term: "0" | "1" | "7" | "9";
  campus: "NB" | "NK" | "CM";
}

const TERM_NAMES: Record<SocTerm["term"], string> = {
  "0": "Winter",
  "1": "Spring",
  "7": "Summer",
  "9": "Fall",
};

const CAMPUS_NAMES: Record<SocTerm["campus"], string> = {
  NB: "New Brunswick",
  NK: "Newark",
  CM: "Camden",
};

/** The term students are planning for: Nov-Dec looks at next Spring, Apr-Oct at Fall. */
export function defaultTerm(now = new Date()): SocTerm {
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (month >= 11) return { year: year + 1, term: "1", campus: "NB" };
  if (month >= 4) return { year, term: "9", campus: "NB" };
  return { year, term: "1", campus: "NB" };
}

export function termLabel(term: SocTerm): string {
  return `${TERM_NAMES[term.term]} ${term.year} (${CAMPUS_NAMES[term.campus]})`;
}

export function parseTerm(input: Record<string, unknown>): SocTerm | { error: string } {
  const year = Number(input.year);
  const term = String(input.term ?? "");
  const campus = String(input.campus ?? "NB").trim().toUpperCase();

  if (Number.isInteger(year) === false) {
    return { error: "year must be an integer." };
  }

  if (term !== "0" && term !== "1" && term !== "7" && term !== "9") {
    return { error: "term must be 0, 1, 7 or 9." };
  }

  if (campus !== "NB" && campus !== "NK" && campus !== "CM") {
    return { error: "campus must be NB, NK or CM." };
  }

  return { year, term, campus };
}
