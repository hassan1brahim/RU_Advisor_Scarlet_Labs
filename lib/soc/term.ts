export interface SocTerm {
  year: number;
  term: "0" | "1" | "7" | "9";
  campus: "NB" | "NK" | "CM";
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
