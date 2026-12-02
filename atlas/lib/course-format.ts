/**
 * One formatter for how a course is written anywhere in the product.
 *
 * Rutgers ships every course title in caps ("INTRODUCTION TO DISCRETE
 * STRUCTURES II"), which reads as database output rather than a product. Each
 * tab had independently decided what to do about that, so the same course
 * looked different in Transcript, Schedule and Graduation. Casing, acronym
 * handling and code formatting now all live here.
 *
 * Note on codes: Rutgers' full form is `01:198:206`, where `01` is the
 * offering school. It is NOT constant — 26 distinct schools appear in a single
 * term, 72% of courses are not `01`, and 65 subjects span more than one school
 * — so it can never be guessed from the subject. It is now persisted
 * (`offeringUnitCode`, #614), and `formatCourseCode` writes the full form when
 * a caller has it and the short form when it does not. Rows synced before the
 * column existed have no unit, so both forms are live at once and the short
 * form stays the safe default.
 */

/**
 * Acronyms that must stay uppercase, confirmed by scanning all 9,453 catalog
 * titles rather than assumed. Three obvious candidates are deliberately ABSENT
 * because the corpus proved them wrong:
 *
 *   IT  — every occurrence is the pronoun ("...AND WHY IT PERSISTS")
 *   PR  — an abbreviation of propulsion ("EVOLUTN AIR&SPACE PR")
 *   SCI — an abbreviation of "science" ("COMP SCI", "MICRO-HLTH SCI LAB"),
 *         not the School of Communication and Information
 *
 * Entries that never appear in the catalog (DNA, SQL, UNIX, ...) are left out
 * on purpose: a dictionary nobody can point at real data for is a liability.
 *
 * Heavy abbreviations (STDY, TPCS, MGMT, HLTH, PSYCH) are NOT acronyms and are
 * not listed — they are the truncation problem described on formatCourseTitle,
 * and shouting them would entrench it.
 */
export const COURSE_TITLE_ACRONYMS = new Set([
  "AI",
  "AIDS",
  "EOF",
  "ESL",
  "GIS",
  "GSAPP",
  "HIV",
  "HR",
  "LGBTQ",
  "MBA",
  "NJMS",
  "NY",
  "RBHS",
  "SAS",
  "SEBS",
  "SMLR",
  "STEM",
  "TV",
  "UK",
  "US",
  "VLSI",
])

/** Acronyms whose correct rendering is not simply uppercase. */
const MIXED_CASE_WORDS = new Map([["PHD", "PhD"]])

/**
 * Roman numerals as an explicit list, not a character-class regex. `/^[IVXLCDM]+$/`
 * also matches real words — MIX, DIV, MILL — and would shout them.
 */
const ROMAN_NUMERALS = new Set([
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
])

/** Kept lowercase inside a title, never at the start or end of one. */
const MINOR_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "on",
  "or",
  "over",
  "per",
  "the",
  "to",
  "via",
  "vs",
  "with",
])

/** Separators that split a compound but stay in the output. */
const SEPARATORS = /([\s\-–—/&:,.()[\]]+)/

function capitalize(word: string): string {
  // Split on the apostrophe so WOMEN'S becomes Women's, not Women'S.
  return word
    .split("'")
    .map((part, index) =>
      index === 0
        ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
        : part.toLowerCase(),
    )
    .join("'")
}

function formatWord(word: string, isEdge: boolean): string {
  const upper = word.toUpperCase()
  const mixed = MIXED_CASE_WORDS.get(upper)
  if (mixed) return mixed
  if (COURSE_TITLE_ACRONYMS.has(upper) || ROMAN_NUMERALS.has(upper)) return upper
  // Anything carrying a digit is a designator (3D, 101, C++) — leave it alone.
  if (/\d/.test(word)) return upper
  if (!isEdge && MINOR_WORDS.has(word.toLowerCase())) return word.toLowerCase()
  return capitalize(word)
}

/**
 * Converts a catalog title to readable title case.
 *
 * A title that already contains lowercase letters is returned untouched: it
 * came from somewhere that formatted it (a student's own transcript entry, a
 * hand-curated string), and re-casing it would only lose information.
 *
 * Truncated catalog titles ("DSGN&ANLYS COMP ALGO") become "Dsgn&Anlys Comp
 * Algo" — still awkward, because 39% of courses have no expanded title in SIS
 * and the abbreviation is mangled at the source. That is a data gap, not a
 * formatting one, and it is left visible rather than papered over.
 */
export function formatCourseTitle(raw: string | null | undefined): string {
  const title = raw?.trim()
  if (!title) return ""
  if (/[a-z]/.test(title)) return title

  const parts = title.split(SEPARATORS)
  // Index of the first and last parts that are actual words, so "of" at either
  // end of a title still gets capitalized.
  const wordIndexes = parts
    .map((part, index) => (/[A-Za-z0-9]/.test(part) ? index : -1))
    .filter((index) => index >= 0)
  const first = wordIndexes[0]
  const last = wordIndexes[wordIndexes.length - 1]

  return parts
    .map((part, index) => {
      if (!/[A-Za-z0-9]/.test(part)) return part
      return formatWord(part, index === first || index === last)
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * The canonical way to write a course code. See the note on the full form above.
 *
 * `unit` is optional and omitted when absent rather than defaulted: a wrong
 * school code names a course that does not exist, which is worse than the
 * shorter form everyone already reads.
 */
export function formatCourseCode(
  subject: string | null | undefined,
  number?: string | null,
  unit?: string | null,
): string {
  if (number == null) return (subject ?? "").trim()
  const s = (subject ?? "").trim()
  const n = number.trim()
  if (!s || !n) return s || n
  const u = unit?.trim()
  return u ? `${u}:${s}:${n}` : `${s}:${n}`
}

/** "4 credits" / "1 credit" / "" when unknown — never a guessed default. */
export function formatCredits(
  credits: number | null | undefined,
  style: "long" | "short" = "long",
): string {
  if (credits == null || !Number.isFinite(credits)) return ""
  if (style === "short") return `${credits} cr`
  return `${credits} ${credits === 1 ? "credit" : "credits"}`
}

/**
 * A WebReg index is five CHARACTERS, but we store it in an `Int` column, so
 * `01234` reads back as `1234`. Pad it back to the form WebReg prints and the
 * student types — anything narrower is a number we invented, not their index.
 *
 * Returns `null` for a value that is not a real index, so a caller can tell
 * "no index" apart from a padded one instead of rendering `00000`.
 */
export function formatIndexNumber(
  value: number | string | null | undefined,
): string | null {
  if (value == null || value === "") return null
  const n = typeof value === "number" ? value : Number(String(value).trim())
  if (!Number.isInteger(n) || n < 1 || n > 99999) return null
  return String(n).padStart(5, "0")
}
