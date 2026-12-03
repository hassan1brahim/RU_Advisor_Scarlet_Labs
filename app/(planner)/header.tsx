"use client"

import { useEffect, useState } from "react"

import { useDark } from "@/atlas/hooks/use-dark"
import { PageLink } from "@/app/page-link"

export function PlannerHeader({ active, canStartOver = false }: { active: "plan" | "chat"; canStartOver?: boolean }) {
  const { t } = useDark()
  // First click asks, second click clears; the ask times out after a few seconds.
  const [confirming, setConfirming] = useState(false)
  const [clearing, setClearing] = useState(false)
  useEffect(() => {
    if (!confirming) return
    const id = setTimeout(() => setConfirming(false), 6000)
    return () => clearTimeout(id)
  }, [confirming])

  async function startOver() {
    if (!confirming) return setConfirming(true)
    setClearing(true)
    await fetch("/api/guest/reset", { method: "POST" }).catch(() => {})
    // Full reload so no cached plan survives.
    window.location.reload()
  }

  const tab = (href: string, label: string, on: boolean) => (
    <PageLink
      href={href}
      style={{
        padding: "8px 14px",
        borderRadius: 999,
        fontSize: 14,
        fontWeight: 600,
        textDecoration: "none",
        color: on ? t.textPri : t.textSec,
        border: on ? `1px solid ${t.accent}` : "1px solid transparent",
        background: on ? t.accentBg : "transparent",
      }}
    >
      {label}
    </PageLink>
  )
  return (
    <header style={{ display: "flex", alignItems: "center", gap: 28, padding: "16px 24px", borderBottom: `1px solid ${t.border}` }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 17, fontWeight: 800, color: t.textPri }}>RU Advisor</span>
        <span style={{ fontSize: 11, letterSpacing: 1.5, color: t.textMuted }}>SCARLET LABS</span>
      </div>
      <nav style={{ display: "flex", gap: 6 }}>
        {tab("/", "Plan", active === "plan")}
        {tab("/ask", "Chat", active === "chat")}
      </nav>
      {canStartOver && (
        <button
          type="button"
          onClick={startOver}
          disabled={clearing}
          style={{
            marginLeft: "auto",
            padding: "8px 14px",
            borderRadius: 999,
            fontSize: 14,
            fontWeight: 600,
            cursor: clearing ? "default" : "pointer",
            color: confirming ? "#fff" : t.textSec,
            background: confirming ? t.accent : "transparent",
            border: `1px solid ${confirming ? t.accent : t.border}`,
          }}
        >
          {clearing ? "Clearing..." : confirming ? "Click again to clear your plan" : "Start over"}
        </button>
      )}
    </header>
  )
}
