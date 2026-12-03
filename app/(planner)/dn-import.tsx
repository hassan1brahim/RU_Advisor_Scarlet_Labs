"use client"

import { useMemo, useState } from "react"

import { AtlasButton } from "@/atlas/components/ui/atlas-controls"
import { useDark } from "@/atlas/hooks/use-dark"
import {
  useAddUserDegree,
  useBulkAddCompleted,
  useGraduationDegrees,
  useParseTranscript,
  useReplaceDegreePlan,
  useUpdateProfile,
} from "@/atlas/lib/api"
import type { GraduationDegree, TranscriptParseResponse } from "@/atlas/types-pkg"
import { registeredFutureCourses } from "@/lib/planner/registered"

const MAX_MATCHES = 8

function DegreePicker({
  label,
  degrees,
  value,
  onChange,
  optional,
}: {
  label: string
  degrees: GraduationDegree[]
  value: GraduationDegree | null
  onChange: (d: GraduationDegree | null) => void
  optional?: boolean
}) {
  const { t } = useDark()
  const [query, setQuery] = useState("")
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return degrees.filter((d) => d.name.toLowerCase().includes(q)).slice(0, MAX_MATCHES)
  }, [degrees, query])

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: t.textSec, letterSpacing: 0.4 }}>
        {label} {optional && <span style={{ color: t.textMuted, fontWeight: 500 }}>(optional)</span>}
      </span>
      {value ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 12px", borderRadius: 12, background: t.surfaceAlt, color: t.textPri, fontSize: 14 }}>
          <span>{value.name}</span>
          <button type="button" onClick={() => onChange(null)} style={{ background: "none", border: "none", color: t.accent, fontSize: 13, cursor: "pointer" }}>
            Change
          </button>
        </div>
      ) : (
        <>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, e.g. Computer Science"
            style={{ padding: "10px 12px", borderRadius: 12, border: `1px solid ${t.borderMed}`, background: t.surface, color: t.textPri, fontSize: 16 }}
          />
          {matches.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", borderRadius: 12, border: `1px solid ${t.border}`, overflow: "hidden" }}>
              {matches.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onChange(d)
                    setQuery("")
                  }}
                  style={{ textAlign: "left", padding: "9px 12px", background: t.surface, border: "none", borderBottom: `1px solid ${t.border}`, color: t.textPri, fontSize: 13, cursor: "pointer" }}
                >
                  {d.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Paste a Degree Navigator audit, pick a major (and minor), and build the plan from it. */
export function DnImport() {
  const { t } = useDark()
  const [text, setText] = useState("")
  const [parsed, setParsed] = useState<TranscriptParseResponse | null>(null)
  const [major, setMajor] = useState<GraduationDegree | null>(null)
  const [minor, setMinor] = useState<GraduationDegree | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const parse = useParseTranscript()
  const bulk = useBulkAddCompleted()
  const profile = useUpdateProfile()
  const addDegree = useAddUserDegree()
  const replacePlan = useReplaceDegreePlan()
  const { data: degrees = [] } = useGraduationDegrees()

  function readPaste() {
    setError(null)
    parse.mutate(text, {
      onSuccess: (res) => {
        if (!res.courses.length && !res.skipped_buckets.length) {
          setError("No courses found. Copy the whole Degree Navigator audit page and paste it again.")
          return
        }
        setParsed(res)
      },
      onError: () => setError("Couldn't read that paste. Try copying the audit page again."),
    })
  }

  async function build() {
    if (!parsed || !major) return
    setSaving(true)
    setError(null)
    try {
      await bulk.mutateAsync({
        courses: parsed.courses.map((c) => ({
          subject: c.subject,
          number: c.number,
          offering_unit: c.offering_unit,
          course_name: c.course_name,
          grade: c.grade,
          semester: c.semester,
          counts_toward_audit: c.counts_toward_audit,
          credits: c.credits,
          section: c.section,
          pr_flag: c.pr_flag,
          external_institution: c.external_institution,
        })),
        transfer_credits: parsed.skipped_buckets.map((b) => ({
          code: b.code,
          course_name: b.course_name,
          semester: b.semester,
          credits: b.credits,
          external_institution: b.external_institution,
        })),
        term_facts: parsed.term_facts ?? [],
        mode: "replace",
      })
      await profile.mutateAsync({ major: major.id, homeCampus: "NB", onboardingDismissed: true })
      if (minor) await addDegree.mutateAsync({ degreeId: minor.id, kind: "minor" })
      // Courses already registered for a term that hasn't started go on the board as planned.
      const registered = registeredFutureCourses(parsed.courses)
      if (registered.length) await replacePlan.mutateAsync(registered)
    } catch {
      setError("Couldn't build your plan. Try again in a moment.")
    } finally {
      setSaving(false)
    }
  }

  const courseCount = parsed ? parsed.courses.length + parsed.skipped_buckets.length : 0

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px 80px", display: "flex", flexDirection: "column", gap: 22 }}>
      <div>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 800, letterSpacing: 2, color: t.accent }}>DEGREE PLAN</p>
        <h1 style={{ margin: "10px 0 8px", fontSize: 40, lineHeight: 1.1, fontWeight: 800, color: t.textPri, letterSpacing: -1 }}>
          Start from your audit.
        </h1>
        <p style={{ margin: 0, fontSize: 16, color: t.textSec, lineHeight: 1.5 }}>
          Open Degree Navigator, select the whole audit page, copy it and paste it below. Nothing is saved past a day.
        </p>
      </div>

      {!parsed ? (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste your Degree Navigator audit here"
            rows={12}
            style={{ width: "100%", padding: 14, borderRadius: 16, border: `1px solid ${t.borderMed}`, background: t.surface, color: t.textPri, fontSize: 16, fontFamily: "inherit", resize: "vertical" }}
          />
          <div>
            <AtlasButton t={t} onClick={readPaste} disabled={!text.trim() || parse.isPending}>
              {parse.isPending ? "Reading..." : "Read my audit"}
            </AtlasButton>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: 20, borderRadius: 20, background: t.surface, border: `1px solid ${t.border}` }}>
          <p style={{ margin: 0, fontSize: 15, color: t.textPri }}>
            Found <strong>{courseCount}</strong> course{courseCount === 1 ? "" : "s"}.{" "}
            <button type="button" onClick={() => setParsed(null)} style={{ background: "none", border: "none", padding: 0, color: t.accent, cursor: "pointer", fontSize: 15 }}>
              Paste again
            </button>
          </p>
          <DegreePicker label="Major" degrees={degrees} value={major} onChange={setMajor} />
          <DegreePicker label="Minor" degrees={degrees} value={minor} onChange={setMinor} optional />
          <div>
            <AtlasButton t={t} onClick={build} disabled={!major || saving}>
              {saving ? "Building your plan..." : "Build my plan"}
            </AtlasButton>
          </div>
        </div>
      )}

      {error && <p style={{ margin: 0, color: t.accent, fontSize: 14 }}>{error}</p>}
    </div>
  )
}
