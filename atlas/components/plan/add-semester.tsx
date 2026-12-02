"use client"

import { useMemo, useState } from "react"
import { Plus } from "lucide-react"

import { AtlasButton, AtlasSelect } from "@/atlas/components/ui/atlas-controls"
import { nextSemesters } from "@/atlas/lib/plan-semesters"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel, termOrdinal } from "@/atlas/lib/terms"
import type { Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }
type Span = "semester" | "year"

/** Adds the semester right after the board's last one, or the next three (a year). */
export function AddSemester({
  t,
  now,
  visible,
  onAdd,
}: {
  t: AppTheme
  now: Semester
  visible: Semester[]
  onAdd: (term: Semester) => void
}) {
  const [span, setSpan] = useState<Span>("semester")
  const last = useMemo(
    () =>
      visible.reduce<Semester>(
        (latest, term) =>
          termOrdinal(term.year, term.term) > termOrdinal(latest.year, latest.term)
            ? term
            : latest,
        now,
      ),
    [now, visible],
  )
  const terms = nextSemesters(last, span === "year" ? 3 : 1)
  const first = terms[0]
  const final = terms[terms.length - 1]
  const label =
    terms.length === 1
      ? termLabel(first.year, first.term)
      : `${termLabel(first.year, first.term)} to ${termLabel(final.year, final.term)}`

  return (
    <div
      style={{
        display: "grid",
        alignContent: "start",
        alignSelf: "flex-start",
        gap: 8,
        width: 268,
        minWidth: 268,
        padding: 14,
        border: `1px dashed ${t.borderMed}`,
        borderRadius: 18,
        background: t.surface,
        boxSizing: "border-box",
      }}
    >
      <AtlasButton t={t} variant="secondary" onClick={() => terms.forEach(onAdd)}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Plus size={15} /> Add {label}
        </span>
      </AtlasButton>
      <AtlasSelect
        t={t}
        value={span}
        onValueChange={(value) => setSpan(value as Span)}
        options={[
          { value: "semester", label: "Semester" },
          { value: "year", label: "Year (3 semesters)" },
        ]}
        ariaLabel="How much to add"
      />
    </div>
  )
}
