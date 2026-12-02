"use client"

import type { AppTheme } from "@/atlas/lib/theme"
import type { AdvisorRoadmap } from "./shared"
import { TERM_LABEL } from "@/atlas/lib/terms"

/**
 * Renders a build_roadmap result as a term-by-term timeline — one card per
 * semester with its courses and credit total, a graduation chip, and an honest
 * callout for anything that couldn't be sequenced. The structured, scannable
 * alternative to the model dumping the plan as a markdown table in prose.
 */
export function RoadmapBoard({ roadmap, t }: { roadmap: AdvisorRoadmap; t: AppTheme }) {
  if (!roadmap.terms.length) return null
  const grad = roadmap.graduates

  return (
    <div style={{ marginTop: 12, borderTop: `1px solid ${t.border}`, paddingTop: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: t.textMuted,
          }}
        >
          Path to graduation
        </div>
        <div style={{ fontSize: 11, color: t.textSec }}>
          {roadmap.terms.length} {roadmap.terms.length === 1 ? "term" : "terms"} · {roadmap.total_credits} cr
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {roadmap.terms.map((term, i) => {
          const isGrad =
            grad != null && grad.year === term.year && grad.term === term.term
          return (
            <div
              key={`${term.year}-${term.term}-${i}`}
              style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 9, padding: "10px 12px" }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: t.textPri }}>
                  {TERM_LABEL[term.term as keyof typeof TERM_LABEL] ?? term.term} {term.year}
                  {isGrad && (
                    <span
                      style={{
                        marginLeft: 6,
                        fontSize: 9.5,
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: 20,
                        background: "rgba(16,185,129,0.12)",
                        color: "#10b981",
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                      }}
                    >
                      🎓 Graduates
                    </span>
                  )}
                </span>
                <span style={{ fontSize: 11, color: t.textMuted, fontFamily: t.mono }}>
                  {term.term_credits} cr
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {term.courses.map((c) => (
                  <div key={c.code} style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span style={{ fontSize: 11.5, fontFamily: t.mono, color: t.textSec, flexShrink: 0 }}>
                      {c.code}
                    </span>
                    <span style={{ fontSize: 13, color: t.textPri, lineHeight: 1.3 }}>
                      {c.title ?? "N/A"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {roadmap.unplaceable.length > 0 && (
        <div
          style={{
            marginTop: 8,
            padding: "8px 12px",
            borderLeft: "3px solid #f59e0b",
            background: "rgba(245,158,11,0.08)",
            borderRadius: 6,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: t.textSec, marginBottom: 4 }}>
            Couldn&apos;t place {roadmap.unplaceable.length}
          </div>
          {roadmap.unplaceable.map((u) => (
            <div key={u.code} style={{ fontSize: 12, color: t.textSec, lineHeight: 1.4 }}>
              <span style={{ fontFamily: t.mono }}>{u.code}</span> · {u.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
