export function examCodeLabel(code: string | null | undefined): string | null {
  const normalized = code?.trim().toUpperCase()
  if (!normalized) return null
  if (["B", "D", "F", "G", "H", "I", "J", "L", "M", "Q"].includes(normalized)) return "Group/common exam"
  return ({
    A: "By arrangement",
    C: "Class-hour exam",
    O: "No exam",
    S: "Evening or Saturday course",
    T: "Online asynchronous exam",
    U: "Project or paper",
  } as Record<string, string>)[normalized] ?? null
}
