"use client"

import { useState } from "react"

import { AtlasButton, AtlasSelect } from "@/atlas/components/ui/atlas-controls"
import { BottomSheet } from "@/atlas/components/ui/bottom-sheet"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel } from "@/atlas/lib/terms"
import type { Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }

export function ChangeSemesterSheet({
  t,
  semester,
  terms,
  courseCount,
  saving,
  onClose,
  onMove,
}: {
  t: AppTheme
  semester: Semester
  terms: Semester[]
  courseCount: number
  saving: boolean
  onClose: () => void
  onMove: (target: Semester) => Promise<unknown>
}) {
  const options = terms
    .filter(
      (term) =>
        term.year !== semester.year || term.term !== semester.term,
    )
    .map((term) => ({
      value: `${term.year}:${term.term}`,
      label: termLabel(term.year, term.term),
    }))
  const [selected, setSelected] = useState(options[0]?.value ?? "")
  return (
    <BottomSheet
      open
      title={`Change ${termLabel(semester.year, semester.term)} to another term`}
      onClose={onClose}
      t={t}
      desktopMaxWidth={520}
    >
      <div style={{ padding: "18px 16px 16px", color: t.textPri }}>
        <p style={{ margin: "0 0 16px", color: t.textMuted, fontSize: 13 }}>
          Move all {courseCount} planned{" "}
          {courseCount === 1 ? "course" : "courses"} from{" "}
          {termLabel(semester.year, semester.term)}.
        </p>
        {options.length ? (
          <>
            <AtlasSelect
              t={t}
              value={selected || options[0].value}
              onValueChange={setSelected}
              options={options}
              ariaLabel="New semester"
            />
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 16,
              }}
            >
              <AtlasButton t={t} variant="ghost" onClick={onClose}>
                Cancel
              </AtlasButton>
              <AtlasButton
                t={t}
                disabled={saving || !selected}
                onClick={() => {
                  const [year, term] = selected.split(":") as [
                    string,
                    Term,
                  ]
                  void onMove({ year, term })
                }}
              >
                Move courses
              </AtlasButton>
            </div>
          </>
        ) : (
          <>
            <p style={{ color: t.textMuted, fontSize: 13 }}>
              Add another semester to the board before moving this one.
            </p>
            <AtlasButton t={t} variant="ghost" onClick={onClose}>
              Close
            </AtlasButton>
          </>
        )}
      </div>
    </BottomSheet>
  )
}
