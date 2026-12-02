// The planning engine's signed-in routes, reached with a one-day guest student.
const ALLOWED = [
  /^auth\/(me|profile)$/,
  /^completed-courses(\/.*)?$/,
  /^transfer-credits(\/.*)?$/,
  /^transcript\/parse$/,
  /^degree-plan(\/.*)?$/,
  /^graduation\/.+$/,
  /^courses(\/.*)?$/,
  /^terms$/,
  /^graph\/.+$/,
  /^calendars(\/active)?$/,
  /^advisor\/.+$/,
];

// One plain segment: no "/", "%" or "\\" after decoding, and never "." or "..".
const SEGMENT = /^[A-Za-z0-9_.:-]+$/;

export function allowedPath(segments: string[]): string | null {
  if (!segments.every((s) => SEGMENT.test(s) && s !== "." && s !== "..")) return null;
  const path = segments.join("/");
  return ALLOWED.some((re) => re.test(path)) ? path : null;
}
