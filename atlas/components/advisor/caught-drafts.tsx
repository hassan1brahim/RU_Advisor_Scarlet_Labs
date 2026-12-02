"use client"

import { useState } from "react"
import { ChevronDown, ChevronRight, ShieldCheck } from "lucide-react"
import { AdvisorMarkdown } from "@/atlas/components/advisor/markdown"
import type { AppTheme } from "@/atlas/lib/theme"

/** One line saying a draft was caught by the checker; click to read what it said. */
export function CaughtDrafts({ drafts, t, isMobile }: { drafts: string[]; t: AppTheme; isMobile: boolean }) {
  const [open, setOpen] = useState(false)
  if (!drafts.length) return null
  const label = drafts.length === 1
    ? "I caught a mistake in my first draft"
    : `I caught mistakes in ${drafts.length} drafts`
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div style={{ marginBottom: 8 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          background: "none", border: "none", padding: 0, cursor: "pointer",
          color: t.textMuted, fontSize: 12, fontFamily: t.sans,
        }}
      >
        <ShieldCheck size={13} />
        <span>{label}</span>
        <Chevron size={13} />
      </button>
      {open && drafts.map((draft, i) => (
        <div
          key={i}
          style={{
            marginTop: 6, padding: "6px 10px", borderLeft: `2px solid ${t.border}`,
            background: t.surfaceAlt, borderRadius: 6, opacity: 0.75,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: t.textMuted, marginBottom: 4 }}>
            Withdrawn draft{drafts.length > 1 ? ` ${i + 1}` : ""} · not reliable
          </div>
          <AdvisorMarkdown content={draft} t={t} isMobile={isMobile} />
        </div>
      ))}
    </div>
  )
}
