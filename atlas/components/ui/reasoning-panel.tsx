"use client"

import { useEffect, useRef, useState } from "react"
import { m, AnimatePresence } from "framer-motion"
import { Brain, ChevronRight } from "lucide-react"
import type { AppTheme } from "@/atlas/lib/theme"

/**
 * The model's own reasoning, as a collapsed disclosure the student can open.
 *
 * `deepseek-v4-flash` is a reasoning model: it emits `reasoning_content` deltas
 * ahead of the answer, and until #748 the client read only `delta.content`, so
 * every one of them was generated, billed, waited on and dropped. This renders
 * them instead.
 *
 * ⚠️ Collapsed by DEFAULT and never auto-opened. Reasoning is scratch work, not
 * advice: a measured sample had the model guessing at course codes it has tools
 * to look up ("640:311? Likely ... maybe discrete? Need infer"). Shown by
 * default that reads as the advisor being unsure of things it in fact verifies
 * a moment later. Behind a disclosure it reads as transparency, which is what
 * it is.
 *
 * ⚠️ Live-only. Reasoning is deliberately NOT persisted with the turn (one hop
 * measured 11,996 deltas / 46,881 chars), so this is empty after a reload. The
 * copy says "this turn" rather than implying a durable record.
 */
export function ReasoningPanel({
  text,
  streaming,
  seconds,
  t,
}: {
  text: string
  /** True while deltas are still arriving, which drives the live affordances. */
  streaming: boolean
  /** Wall-clock seconds spent reasoning, once known. */
  seconds?: number | null
  t: AppTheme
}) {
  const [open, setOpen] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)

  // Follow the tail while it streams, but only when the panel is actually open
  // — scrolling a collapsed element is wasted work, and if the student scrolls
  // up to read something we stop fighting them for the scroll position.
  const pinnedRef = useRef(true)
  useEffect(() => {
    const el = bodyRef.current
    if (!open || !streaming || !el || !pinnedRef.current) return
    el.scrollTop = el.scrollHeight
  }, [text, open, streaming])

  if (!text.trim()) return null

  const label = streaming ? "Thinking…" : seconds != null ? `Thought for ${seconds}s` : "Thinking"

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
        margin: "6px 0",
        fontFamily: t.sans,
        overflow: "hidden",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          width: "100%",
          padding: "10px 12px",
          background: "none",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          font: "inherit",
          color: t.textSec,
        }}
      >
        <m.span
          style={{ display: "inline-flex", flexShrink: 0 }}
          animate={streaming ? { opacity: [1, 0.45, 1] } : { opacity: 1 }}
          transition={streaming ? { repeat: Infinity, duration: 1.4 } : { duration: 0.2 }}
        >
          <Brain size={15} style={{ color: t.accent }} />
        </m.span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: t.textSec }}>{label}</span>
        <m.span
          style={{ display: "inline-flex", marginLeft: "auto", flexShrink: 0 }}
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronRight size={15} style={{ color: t.textMuted }} />
        </m.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <m.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.65, 0.3, 0.9] }}
            style={{ overflow: "hidden" }}
          >
            <div
              ref={bodyRef}
              onScroll={(e) => {
                const el = e.currentTarget
                pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
              }}
              style={{
                maxHeight: 240,
                overflowY: "auto",
                padding: "0 12px 11px",
                borderTop: `1px solid ${t.border}`,
                marginTop: 1,
                paddingTop: 10,
                fontFamily: t.mono,
                fontSize: 12,
                lineHeight: 1.65,
                color: t.textMuted,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {text}
            </div>
            <div
              style={{
                padding: "0 12px 10px",
                fontSize: 11,
                lineHeight: 1.5,
                color: t.textMuted,
                fontStyle: "italic",
              }}
            >
              Atlas&rsquo;s working notes for this turn, not its advice. They are not saved.
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </m.div>
  )
}
