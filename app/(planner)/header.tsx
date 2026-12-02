"use client"

import { useDark } from "@/atlas/hooks/use-dark"
import { PageLink } from "@/app/page-link"

export function PlannerHeader({ active }: { active: "plan" | "chat" }) {
  const { t } = useDark()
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
    </header>
  )
}
