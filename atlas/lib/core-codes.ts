// Full names for Rutgers core codes, mirroring WebReg's "Core Code" dropdown.
export const CORE_CODE_NAMES: Readonly<Record<string, string>> = {
  CE: "Non-Core: Community Engagement",
  AHo: "Philosophical and Theoretical Issues",
  AHp: "Arts and Literatures",
  AHq: "Nature of Languages",
  AHr: "Critical Creative Expression",
  CCD: "Diversities and Social Inequalities",
  CCO: "Our Common Future",
  HST: "Historical Analysis",
  NS: "Natural Sciences",
  QQ: "Quantitative Information",
  QR: "Mathematical or Formal Reasoning",
  WC: "Writing and Communication",
  WCr: "Writing and Communication, Revision",
  WCd: "Writing and Communication in a Discipline",
  ITR: "Information Technology and Research",
  SCL: "Social Analysis",
  ECN: "SEBS Core: Economic Analysis",
  GVT: "SEBS Core: Government/Regulatory Analysis",
  SOEHS: "SOE: Approved Humanities/Social Science",
}

/** "CCD" -> "Diversities and Social Inequalities"; unknown codes fall back to the code itself. */
export function coreCodeName(code: string): string {
  return CORE_CODE_NAMES[code] ?? `Core code ${code}`
}
