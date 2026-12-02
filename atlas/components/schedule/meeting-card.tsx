"use client"

import { useState } from "react"

import type { AppTheme } from "@/atlas/lib/theme"
import { writeClipboardText } from "@/atlas/lib/clipboard-copy"
import { LocationLink } from "@/atlas/components/ui/location-link"
import { coreCodeName } from "@/atlas/lib/core-codes"
import { fmtTime, type PlacedMeeting, type SchedSection } from "./grid"

// The rich detail card shown on hover over a calendar tile (Schedule tab + the
// Social "Shared week" overlay). The tile itself stays sparse so it fits a small
// block; everything else — full course name, code:index, section, time, room,
// campus, instructor + RMP rating, credits, core codes — lives here.

export interface MeetingCardProps {
  t: AppTheme
  s: SchedSection
  /** The specific meeting being hovered (drives time/room/campus). Omit for async. */
  meeting?: Pick<PlacedMeeting<SchedSection>, "start" | "end" | "loc" | "campus" | "building" | "room">
  /** Social calendar leads with whose schedule it is ("You" / a friend's name). */
  owner?: string | null
  /** Hide room/campus (friend privacy toggle). */
  hideLocations?: boolean
  onChangeSection?: () => void
  /** Show "Copy index". The card owns the copy so it can report whether it worked. */
  canCopyIndex?: boolean
  onViewCourse?: () => void
}

function Row({ t, icon, children }: { t: AppTheme; icon: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 7, marginTop: 4 }}>
      <span style={{ fontSize: 12, flexShrink: 0, width: 15, textAlign: "center" }} aria-hidden>{icon}</span>
      <span style={{ fontSize: 12, color: t.textSec }}>{children}</span>
    </div>
  )
}

export function MeetingCard({ t, s, meeting, owner, hideLocations, onChangeSection, canCopyIndex, onViewCourse }: MeetingCardProps) {
  const [copied, setCopied] = useState<"idle" | "ok" | "failed">("idle")
  const loc = !hideLocations ? meeting?.loc : null
  const campus = !hideLocations ? meeting?.campus : null
  return (
    <div style={{ minWidth: 170, maxWidth: 230 }}>
      {owner && (
        <div style={{ fontSize: 10, fontWeight: 700, color: t.textMuted, letterSpacing: "0.04em", textTransform: "uppercase", marginBottom: 3 }}>{owner}</div>
      )}
      <div style={{ fontSize: 13, fontWeight: 800, color: t.textPri, lineHeight: 1.2 }}>{s.title}</div>
      <div style={{ fontSize: 11, fontFamily: t.mono, color: t.textMuted, marginTop: 2 }}>
        {s.code}:{s.index}{s.section ? ` · §${s.section}` : ""}
      </div>
      <Row t={t} icon="🕐">{meeting ? `${fmtTime(meeting.start)} – ${fmtTime(meeting.end)}` : "Asynchronous / TBA"}</Row>
      {/* Rendered from `loc`, not from `meeting` directly: `hideLocations` is a
          friend's privacy toggle, and a link would otherwise put the room they
          chose to hide into an href. */}
      {loc && meeting && (
        <Row t={t} icon="📍">
          <LocationLink meeting={meeting} loc={loc} color={t.red} />
        </Row>
      )}
      {campus && <Row t={t} icon="🗺️">{campus}</Row>}
      {s.instructor && <Row t={t} icon="👤">{s.instructor}</Row>}
      <Row t={t} icon="📚">{s.credits ?? "?"} credit{s.credits === "1" ? "" : "s"}</Row>
      {s.coreCodes?.map((code) => (
        <Row key={code} t={t} icon="🎓">Core {code} · {coreCodeName(code)}</Row>
      ))}
      {s.rating != null && (
        <Row t={t} icon="⭐">RMP {s.rating.toFixed(1)}{s.numRatings ? ` · ${s.numRatings} ratings` : ""}</Row>
      )}
      {(onChangeSection || canCopyIndex || onViewCourse) && (
        <div style={{ display: "grid", gap: 6, marginTop: 10, paddingTop: 9, borderTop: `1px solid ${t.border}` }}>
          {onChangeSection && <button type="button" onClick={onChangeSection} style={{ minHeight: 32, border: `1px solid ${t.border}`, borderRadius: 8, background: t.surface, color: t.textPri, fontSize: 11, fontWeight: 700 }}>Change section</button>}
          {canCopyIndex && (
            <button
              type="button"
              onClick={async () => {
                const ok = await writeClipboardText(String(s.index))
                setCopied(ok ? "ok" : "failed")
                setTimeout(() => setCopied("idle"), 1600)
              }}
              style={{ minHeight: 32, border: `1px solid ${copied === "failed" ? t.red : t.border}`, borderRadius: 8, background: copied === "ok" ? t.greenBg : t.surface, color: copied === "ok" ? t.green : copied === "failed" ? t.red : t.textPri, fontSize: 11, fontWeight: 700 }}
            >
              {copied === "ok" ? `Copied ${s.index}` : copied === "failed" ? "Couldn't copy" : "Copy index"}
            </button>
          )}
          {onViewCourse && <button type="button" onClick={onViewCourse} style={{ minHeight: 30, border: 0, background: "transparent", color: t.accent, fontSize: 11, fontWeight: 700 }}>View course →</button>}
        </div>
      )}
    </div>
  )
}
