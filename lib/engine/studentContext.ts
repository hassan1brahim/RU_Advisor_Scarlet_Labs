import "server-only";

import { engineGet } from "@/lib/engine/guest";

interface Completed {
  subject: string;
  number: string;
  offering_unit?: string | null;
  semester?: string | null;
}

interface Plan {
  courses: { subject: string; number: string; year: string; term: string }[];
  requirements: {
    name: string;
    role: string;
    projected_fraction?: number | null;
    progress_fraction: number | null;
    groups: { title: string; remaining_needed: number }[];
  }[];
}

const MAX_GROUPS = 12;

function code(c: { subject: string; number: string; offering_unit?: string | null }): string {
  return `${c.offering_unit ? `${c.offering_unit}:` : ""}${c.subject}:${c.number}`;
}

function pct(v: number | null | undefined): string {
  return v == null ? "unknown" : `${Math.round(v * 100)}%`;
}

/** A short plain-text summary of the student's pasted record and plan, or "" when there is none. */
export async function studentContext(token: string): Promise<string> {
  const [completed, plan] = await Promise.all([
    engineGet<Completed[]>("completed-courses", token),
    engineGet<Plan>("degree-plan", token),
  ]);
  const lines: string[] = [];
  if (plan?.requirements.length) {
    for (const p of plan.requirements) {
      lines.push(`Program: ${p.name} (${p.role.replace("_", " ")}), ${pct(p.progress_fraction)} done.`);
      const open = p.groups.filter((g) => g.remaining_needed > 0).slice(0, MAX_GROUPS);
      if (open.length) {
        lines.push(`  Still needed: ${open.map((g) => `${g.title} (${g.remaining_needed})`).join("; ")}`);
      }
    }
  }
  if (completed?.length) lines.push(`Completed courses: ${completed.map(code).join(", ")}`);
  if (plan?.courses.length) {
    const byTerm = new Map<string, string[]>();
    for (const c of plan.courses) {
      const key = `${c.term} ${c.year}`;
      byTerm.set(key, [...(byTerm.get(key) ?? []), `${c.subject}:${c.number}`]);
    }
    lines.push(`Planned: ${[...byTerm].map(([t, cs]) => `${t}: ${cs.join(", ")}`).join(" | ")}`);
  }
  return lines.length ? `The student's record from their Degree Navigator paste:\n${lines.join("\n")}` : "";
}
