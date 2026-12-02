const ACCENT = { accent: "#CC0033", accentHov: "#A30029", bg: "rgba(204,0,51,0.08)" }

export interface AppTheme {
  bg: string; bgRaised: string; surface: string; surfaceHov: string; surfaceAlt: string
  border: string; borderMed: string; borderStr: string
  textPri: string; textSec: string; textMuted: string
  accent: string; accentHov: string; accentBg: string; accentWash: string; accentInk: string
  green: string; greenBg: string; greenWash: string
  amber: string; amberBg: string; amberWash: string
  red: string; redBg: string
  blue: string; blueBg: string
  progressTrack: string
  serif: string; sans: string; mono: string; quote: string
  // Friendly design-system tokens (rounded corners + soft card elevation).
  radiusSm: number; radiusMd: number; radiusLg: number; radiusXl: number; pill: number
  shadowCard: string
}

export function makeTheme(dark: boolean): AppTheme {
  const p = ACCENT
  return {
    bg:         dark ? "#15171c" : "#f7f4ec",
    bgRaised:   dark ? "#191c22" : "#fbf9f3",
    surface:    dark ? "#1c1f27" : "#ffffff",
    surfaceHov: dark ? "#232730" : "#f1ede2",
    surfaceAlt: dark ? "#2a2e38" : "#ebe6d6",
    border:     dark ? "rgba(255,255,255,0.06)" : "rgba(43,40,30,0.08)",
    borderMed:  dark ? "rgba(255,255,255,0.14)" : "rgba(43,40,30,0.18)",
    borderStr:  dark ? "rgba(255,255,255,0.24)" : "rgba(43,40,30,0.32)",
    textPri:    dark ? "#e8eaee" : "#1f1d17",
    // Alphas raised to pass WCAG AA (>=4.5:1 on our bg): textMuted was 2.3:1
    // (light) / 3.0:1 (dark) and failed on every route; textSec nudged up too so
    // the muted/secondary hierarchy stays visible. Contrast checked in-repo.
    textSec:    dark ? "rgba(232,234,238,0.72)" : "rgba(31,29,23,0.72)",
    textMuted:  dark ? "rgba(232,234,238,0.56)" : "rgba(31,29,23,0.62)",
    accent:     p.accent,
    accentHov:  p.accentHov,
    accentBg:   dark ? "rgba(204,0,51,0.15)" : p.bg,
    accentWash: dark ? "rgba(204,0,51,0.10)" : "#FDF2F4",
    accentInk:  "#ffffff",
    green:      dark ? "#5eb784" : "#2d7a4d", greenBg: dark ? "rgba(94,183,132,0.10)"  : "rgba(45,122,77,0.08)",
    // Washes are opaque raised surfaces. The alpha *Bg tokens remain distinct
    // when a status pill is layered on top of one of these larger bands.
    greenWash:  dark ? "#1b241f" : "#F2F8F3",
    amber:      dark ? "#d4a04a" : "#a07520", amberBg: dark ? "rgba(212,160,74,0.10)"  : "rgba(160,117,32,0.08)",
    amberWash:  dark ? "#241f16" : "#FFF8E8",
    red:        dark ? "#d97373" : "#a83838", redBg:   dark ? "rgba(217,115,115,0.10)" : "rgba(168,56,56,0.08)",
    // Planned-but-not-taken work (Plan tab), distinct from in-progress amber.
    blue:       dark ? "#7aaee6" : "#2f64a8", blueBg:  dark ? "rgba(122,174,230,0.12)" : "rgba(47,100,168,0.08)",
    progressTrack: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
    // Friendly redesign: Plus Jakarta Sans (rounded geometric) drives both UI
    // headings (`serif` token, kept for a stable name) and body (`sans`). The
    // The one demoted brand quote uses a system serif (`quote`) — not worth a
    // webfont. Revert the redesign via git (Inter/Source Serif were dropped).
    serif: "var(--font-plus-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif",
    sans:  "var(--font-plus-jakarta), 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    mono:  "var(--font-jetbrains), 'SF Mono', Menlo, monospace",
    quote: "Georgia, 'Times New Roman', serif",
    radiusSm: 12, radiusMd: 16, radiusLg: 20, radiusXl: 24, pill: 999,
    shadowCard: dark ? "0 4px 16px rgba(0,0,0,0.30)" : "0 4px 16px rgba(31,29,23,0.08)",
  }
}
