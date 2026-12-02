"use client"

import { m, AnimatePresence } from "framer-motion"
import { CheckCircle2, CircleDotDashed } from "lucide-react"
import type { AppTheme } from "@/atlas/lib/theme"

export interface PlanStep {
  id: string
  label: string
  status: "in-progress" | "completed"
  /** How many consecutive identical steps this row collapses (shown as ×N when > 1). */
  count?: number
}

/**
 * The advisor's live "thinking" view: an animated checklist that fills in as the
 * agent calls tools. Each tool call adds an in-progress row; its result checks
 * the row off. Adapted from 21st.dev's isaiahbjork/agent-plan — driven by the
 * real step stream and wired to the app theme (no static tasks/subtasks/MCP).
 */
export function AgentPlan({
  steps,
  t,
  title = "Thinking…",
}: {
  steps: PlanStep[]
  t: AppTheme
  title?: string
}) {
  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.2, 0.65, 0.3, 0.9] }}
      style={{
        background: t.surface,
        border: `1px solid ${t.border}`,
        borderRadius: 20,
        boxShadow: t.shadowCard,
        padding: "10px 12px",
        margin: "6px 0",
        fontFamily: t.sans,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: steps.length ? 9 : 0 }}>
        <span style={{ display: "inline-flex", gap: 3 }}>
          {[0, 1, 2].map((d) => (
            <span
              key={d}
              style={{
                width: 5, height: 5, borderRadius: "50%", background: t.accent,
                animation: `advPulse 1s ${d * 0.15}s infinite`,
              }}
            />
          ))}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: t.textSec }}>{title}</span>
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 5 }}>
        <AnimatePresence initial={false}>
          {steps.map((s) => (
            <m.li
              key={s.id}
              layout
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              style={{
                display: "flex", alignItems: "center", gap: 8, fontSize: 13,
                color: s.status === "completed" ? t.textMuted : t.textPri,
              }}
            >
              {s.status === "completed" ? (
                <CheckCircle2 size={15} style={{ color: t.green, flexShrink: 0 }} />
              ) : (
                <m.span
                  style={{ display: "inline-flex", flexShrink: 0 }}
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, ease: "linear", duration: 1.2 }}
                >
                  <CircleDotDashed size={15} style={{ color: t.accent }} />
                </m.span>
              )}
              <span>{s.label}</span>
              {s.count && s.count > 1 && (
                <span style={{ color: t.textMuted, fontFamily: t.mono, fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
                  ×{s.count}
                </span>
              )}
            </m.li>
          ))}
        </AnimatePresence>
      </ul>
    </m.div>
  )
}
