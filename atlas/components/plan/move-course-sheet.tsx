"use client"

import { useState } from "react"

import {
  AtlasButton,
  AtlasSelect,
} from "@/atlas/components/ui/atlas-controls"
import { BottomSheet } from "@/atlas/components/ui/bottom-sheet"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel } from "@/atlas/lib/terms"
import type { Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }

export function MoveCourseSheet({
  t,
  code,
  current,
  terms,
  saving,
  onMove,
  onClose,
}: {
  t: AppTheme
  code: string
  current: Semester
  terms: Semester[]
  saving: boolean
  onMove: (target: Semester) => Promise<unknown> | void
  onClose: () => void
}) {
  const options = terms.filter(
    (term) => term.year !== current.year || term.term !== current.term,
  )
  const [selected, setSelected] = useState(
    options[0] ? `${options[0].year}:${options[0].term}` : "",
  )
  return (
    <BottomSheet
      open
      title={`Move ${code} to another semester`}
      onClose={onClose}
      t={t}
      desktopMaxWidth={520}
    >
      <div style={{ padding: 16 }}>
        <p style={{ margin: "0 0 16px", color: t.textMuted, fontFamily: t.mono, fontSize: 12 }}>
          {code}
        </p>
        {options.length ? (
          <div style={{ display: "grid", gap: 12 }}>
            <AtlasSelect
              t={t}
              value={selected}
              onValueChange={setSelected}
              ariaLabel="Move course to semester"
              width="100%"
              options={options.map((term) => ({
                value: `${term.year}:${term.term}`,
                label: termLabel(term.year, term.term),
              }))}
            />
            <AtlasButton
              t={t}
              fullWidth
              disabled={saving || !selected}
              onClick={() => {
                const [year, term] = selected.split(":") as [string, Term]
                void onMove({ year, term })
              }}
            >
              Move course
            </AtlasButton>
          </div>
        ) : (
          <p style={{ color: t.textMuted }}>
            Add another semester before moving this course.
          </p>
        )}
      </div>
    </BottomSheet>
  )
}
