"use client"

import type { AppTheme } from "@/atlas/lib/theme"

/**
 * Friendly redesign page header (from the mockup set): a small red eyebrow, a
 * big 800-weight title, and an optional lede. Used at the top of each tab.
 */
export function PageHeader({
  t, eyebrow, title, lede, isMobile, right,
}: {
  t: AppTheme
  eyebrow: string
  title: string
  lede?: string
  isMobile?: boolean
  right?: React.ReactNode
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: isMobile ? 20 : 28 }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, color: t.accent, fontSize: 12, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: t.sans }}>
          {eyebrow}
        </p>
        <h1 style={{ margin: "8px 0 0", fontSize: isMobile ? 28 : 38, lineHeight: 1.05, fontWeight: 800, color: t.textPri, letterSpacing: "-0.02em", fontFamily: t.sans }}>
          {title}
        </h1>
        {lede && (
          <p style={{ margin: "12px 0 0", color: t.textSec, maxWidth: 680, lineHeight: 1.6, fontSize: 15, fontFamily: t.sans }}>
            {lede}
          </p>
        )}
      </div>
      {right && <div style={{ flexShrink: 0 }}>{right}</div>}
    </div>
  )
}
