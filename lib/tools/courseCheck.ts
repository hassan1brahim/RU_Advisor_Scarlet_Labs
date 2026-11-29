// "01:198:112" (school:subject:number) and "198:112" (subject:number).
const FULL_CODE = /(?<![\d:])\d{2}:\d{3}:\d{3}(?![\d:])/g;
const SHORT_CODE = /(?<![\d:])\d{3}:\d{3}(?![\d:])/g;

export function extractCourseCodes(answer: string): { full: string[]; short: string[] } {
  const full = [...new Set(answer.match(FULL_CODE) ?? [])];
  const short = [...new Set(answer.match(SHORT_CODE) ?? [])];
  return { full, short };
}
