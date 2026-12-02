// Theme-aware, in-component loading skeletons for the inline-styled tabs
// (Courses / Schedule / Graduation / Social). These replace bare "Loading…"
// text on the data-fetch path: content-shaped placeholders read as "the thing
// is already loading" and hold layout so nothing jumps when data pops in.
// Uses the inline AppTheme (surface/border) for color to match each tab, plus
// Tailwind's `animate-pulse` for the shimmer.
import type { CSSProperties } from "react"
import type { AppTheme } from "@/atlas/lib/theme"

const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
}

export function SkeletonBlock({
  t,
  height = 64,
  radius = 12,
}: {
  t: AppTheme
  height?: number | string
  radius?: number
}) {
  return (
    <div
      className="animate-pulse"
      style={{
        height,
        borderRadius: radius,
        background: t.surface,
        border: `1px solid ${t.border}`,
      }}
    />
  )
}

export function SkeletonRows({ t, n = 5, height = 64 }: { t: AppTheme; n?: number; height?: number }) {
  return (
    <div role="status" aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={srOnly}>Loading</span>
      {Array.from({ length: n }).map((_, i) => (
        <SkeletonBlock key={i} t={t} height={height} />
      ))}
    </div>
  )
}

export function SkeletonCards({ t, n = 4 }: { t: AppTheme; n?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
        gap: 12,
      }}
    >
      <span style={srOnly}>Loading</span>
      {Array.from({ length: n }).map((_, i) => (
        <SkeletonBlock key={i} t={t} height={132} radius={20} />
      ))}
    </div>
  )
}
