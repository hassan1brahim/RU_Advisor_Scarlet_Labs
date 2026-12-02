"use client"

import { useMemo, useRef } from "react"
import type { AppTheme } from "@/atlas/lib/theme"
import { Tip } from "@/atlas/components/ui/tooltip"
import { MeetingCard } from "./meeting-card"
import { DAY_FULL, fitHourRange, fmtTime, packDay, subjectColor, type PlacedMeeting, type SchedSection } from "./grid"
import { fmtClock, fmtHour, fmtHourNumber } from "@/atlas/lib/meeting-format"
import { useIsMobile } from "@/atlas/hooks/use-mobile"
import { breakableTitle, fitTitleSize, MIN_HEIGHT_FOR_ROOM, TITLE_MIN_SIZE, useDayColumnMetrics } from "./fit-title"

/**
 * The week-grid renderer shared by the full Schedule tab and any compact
 * preview (e.g. MiniSchedule). `compact` strips per-block detail (title, time
 * label, the async-course list) and shrinks the row height/day header, but
 * reuses the exact same packDay layout + conflict styling (red border + glow)
 * so clashes read identically in both places. `showLabels` (compact-only)
 * additionally renders the course code on each tile and swaps the plain
 * `title` tooltip for the same hover card (`MeetingCard`) the full grid uses,
 * for previews that want more than a bare "does it fit" check.
 */
/**
 * Colors for content drawn ON a palette block. The subject palette in ./grid is
 * a fixed set of light pastels in BOTH themes, so anything painted on top of it
 * must stay theme-independent: t.textPri would be near-white on a pastel in
 * dark mode, and t.red in dark mode is a light red that vanishes against one.
 */
const ON_PALETTE_INK = "#262421"
const ON_PALETTE_CONFLICT = "#d14343"
const ON_PALETTE_CONFLICT_TEXT = "#b53030"

export function CalendarGrid({
  sections,
  days,
  conflicts,
  t,
  onRemove,
  compact = false,
  showLabels = false,
  colorFor = (s) => subjectColor(s.code),
}: {
  sections: SchedSection[]
  days: readonly string[]
  conflicts: Set<number>
  t: AppTheme
  onRemove?: (index: number) => void
  /** Compact mode: no hour gutter, no in-block time/title text, shrunk row height/day header, no async list. */
  compact?: boolean
  /** Compact-only: show the course code on each tile + the full MeetingCard hover, instead of a bare title-attribute tooltip. */
  showLabels?: boolean
  /** Per-block color. Defaults to per-subject coloring (the main grid); a
   * compact preview can instead pass a two-tone "candidate vs existing" fn.
   * Receives the meeting being drawn as well as its section, since campus (and
   * so `campusColor`) varies BETWEEN a section's meetings; `m` is omitted only
   * for the async/TBA list, which has no meeting. */
  colorFor?: (s: SchedSection, m?: PlacedMeeting<SchedSection>) => { bg: string; bar: string; text: string }
}) {
  const isMobile = useIsMobile()
  const { start: startH, end: endH } = useMemo(() => fitHourRange(sections), [sections])
  // Taller hours on a phone: a ~45px column needs the height to fit a
  // wrapped course name, its time and its room.
  const rowH = compact ? 24 : isMobile ? 64 : 44
  // A phone gives every pixel to the day columns: bare hour numbers only.
  const gutterW = isMobile ? 20 : 52
  const fitTitles = isMobile && !compact
  const gridRef = useRef<HTMLDivElement>(null)
  const { dayWidth: dayW, fontFamily } = useDayColumnMetrics(gridRef, { enabled: fitTitles, gutterWidth: gutterW, dayCount: days.length })
  const total = (endH - startH) * rowH
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i)
  const asyncs = sections.filter((s) => s.async)

  return (
    <div>
      <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
      <div ref={gridRef} style={{ display: "flex", minWidth: isMobile ? (compact ? days.length * 44 : gutterW + days.length * 44) : undefined, border: `1px solid ${t.border}`, borderRadius: compact ? 8 : 10, overflow: "hidden", background: t.surface }}>
        {!compact && (
          <div style={{ width: gutterW, flexShrink: 0, paddingTop: 34 }}>
            {hours.map((x) => (
              <div key={x} style={{ height: rowH, fontSize: isMobile ? 9 : 10, color: t.textMuted, fontFamily: t.mono, textAlign: "right", paddingRight: isMobile ? 3 : 8, whiteSpace: "nowrap", transform: "translateY(-6px)" }}>{isMobile ? fmtHourNumber(x) : fmtHour(x)}</div>
            ))}
          </div>
        )}
        {days.map((d, di) => {
          // assign side-by-side columns for overlapping meetings (shared engine)
          const placed = packDay(sections, d)
          return (
            <div key={d} style={{ flex: isMobile ? "1 0 44px" : 1, minWidth: isMobile ? 44 : 0, borderLeft: compact && di === 0 ? "none" : `1px solid ${t.border}` }}>
              <div style={{
                height: compact ? 26 : 34, display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: compact ? 10 : 11, fontWeight: compact ? 800 : 700, color: t.textSec,
                borderBottom: compact ? `1px solid ${t.border}` : `2px solid ${t.borderMed}`, background: t.surfaceHov,
              }}>
                {isMobile || compact ? d : DAY_FULL[d]}
              </div>
              <div style={{ position: "relative", height: total, background: t.surface }}>
                {!compact && hours.map((_, i) => <div key={i} style={{ position: "absolute", top: i * rowH, left: 0, right: 0, height: rowH, borderBottom: `1px solid ${t.border}` }} />)}
                {placed.map((m) => {
                  const c = colorFor(m.s, m), bad = conflicts.has(m.s.index)
                  const top = ((m.a - startH * 60) / 60) * rowH, ht = ((m.b - m.a) / 60) * rowH
                  // Cluster-wide denominator from packDay; see the note there.
                  const wPct = (100 / m.ncol) * m.span, leftPct = (m.col * 100) / m.ncol
                  const block = (
                    <div style={{
                      position: "absolute", top,
                      height: Math.max(ht - (compact ? 2 : 3), compact ? 18 : 30),
                      left: `calc(${leftPct}% + ${isMobile ? 1 : 3}px)`,
                      width: `calc(${wPct}% - ${isMobile ? 2 : 6}px)`,
                      background: c.bg,
                      border: bad ? `2px solid ${ON_PALETTE_CONFLICT}` : `1px solid ${compact ? t.border : "rgba(0,0,0,0.07)"}`,
                      borderLeft: `3px solid ${c.bar}`,
                      borderRadius: compact ? 5 : 6,
                      padding: compact ? "2px 4px" : isMobile ? "3px 3px 3px 4px" : "4px 6px",
                      overflow: "hidden",
                      boxShadow: bad ? "0 0 0 3px rgba(209,67,67,0.16)" : "none",
                      zIndex: bad ? 2 : 1,
                      cursor: "help",
                    }}>
                      {onRemove && !compact && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onRemove(m.s.index) }}
                          aria-label={`Remove ${m.s.title}`}
                          title="Drop from calendar"
                          style={{ position: "absolute", top: 2, right: 2, width: 24, height: 24, lineHeight: 1, fontSize: 12, border: "none", borderRadius: 6, background: "rgba(255,255,255,0.72)", color: c.text, cursor: "pointer", padding: 0, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3 }}
                        >✕</button>
                      )}
                      {!compact && isMobile && (
                        // A phone column is ~55px: the full time range alone
                        // wrapped four lines and hid the course name. Name
                        // first; the block's position already gives the time.
                        <>
                          <div style={{ fontSize: fitTitleSize(m.s.title, (dayW * wPct) / 100 - 13 - (onRemove ? 16 : 0), fontFamily) ?? TITLE_MIN_SIZE, fontWeight: 700, color: ON_PALETTE_INK, lineHeight: 1.15, wordBreak: "keep-all", overflowWrap: "normal", paddingRight: onRemove ? 16 : 0 }}>{breakableTitle(m.s.title)}</div>
                          {/* Zero-width space: lets the range wrap after the dash instead of being cut off. */}
                          <div style={{ fontSize: 8.5, color: c.text, fontWeight: 600, lineHeight: 1.2, marginTop: 3 }}>{fmtClock(m.start)}–{"\u200b"}{fmtClock(m.end)}</div>
                          {m.loc && ht >= MIN_HEIGHT_FOR_ROOM && <div style={{ fontSize: 8.5, color: c.text, lineHeight: 1.2, marginTop: 1, overflowWrap: "break-word" }}>{m.loc}</div>}
                          {bad && <div style={{ fontSize: 8, fontWeight: 700, color: ON_PALETTE_CONFLICT_TEXT, marginTop: 1 }}>⚠ CONFLICT</div>}
                        </>
                      )}
                      {!compact && !isMobile && (
                        <>
                          <div style={{ fontSize: 9, color: c.text, fontFamily: t.mono, fontWeight: 600, paddingRight: onRemove ? 16 : 0 }}>{fmtTime(m.start)} – {fmtTime(m.end)}</div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: ON_PALETTE_INK, lineHeight: 1.15, margin: "1px 0" }}>{m.s.title}</div>
                          {bad && <div style={{ fontSize: 8, fontWeight: 700, color: ON_PALETTE_CONFLICT_TEXT, marginTop: 1, letterSpacing: "0.03em" }}>⚠ TIME CONFLICT</div>}
                        </>
                      )}
                      {compact && showLabels && (
                        <div style={{ fontSize: 8, fontWeight: 800, color: c.text, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {m.s.code}
                        </div>
                      )}
                    </div>
                  )
                  // A section with two meetings on the same day (e.g. a lecture
                  // plus a same-day recitation) shares {index, day} — include the
                  // start time so both get distinct keys instead of colliding.
                  const key = `${m.s.index}-${d}-${m.start}`
                  if (compact && !showLabels) {
                    return (
                      <div key={key} title={`${m.s.code}\n${fmtTime(m.start)} – ${fmtTime(m.end)}${bad ? " · time conflict" : ""}`}>
                        {block}
                      </div>
                    )
                  }
                  return (
                    <Tip key={key} t={t} tapToggle content={<MeetingCard t={t} s={m.s} meeting={m} />}>
                      {block}
                    </Tip>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      </div>
      {!compact && asyncs.length > 0 && (
        <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: t.textMuted, letterSpacing: "0.06em", textTransform: "uppercase" }}>Asynchronous / TBA</span>
          {asyncs.map((s) => {
            const c = colorFor(s)
            return <Tip key={s.index} t={t} tapToggle content={<MeetingCard t={t} s={s} />}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, background: c.bg, borderLeft: `3px solid ${c.bar}`, borderRadius: 6, padding: "5px 10px", cursor: "help" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: ON_PALETTE_INK }}>{s.title}</span>
                <span style={{ fontSize: 10, color: c.text, fontFamily: t.mono }}>{s.code}:{s.index} · ({s.credits ?? "?"} cr)</span>
              </span>
            </Tip>
          })}
        </div>
      )}
    </div>
  )
}
