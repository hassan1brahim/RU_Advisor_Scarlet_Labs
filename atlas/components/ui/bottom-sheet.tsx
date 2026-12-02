"use client"

import { useEffect, useRef, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"

import type { AppTheme } from "@/atlas/lib/theme"
import { useDialogChrome } from "./use-dialog-chrome"

export function BottomSheet({
  open,
  title,
  onClose,
  t,
  children,
  footer,
  desktopMaxWidth = 720,
  initialFocusRef,
}: {
  open: boolean
  title: string
  onClose: () => void
  t: AppTheme
  children: ReactNode
  footer?: ReactNode
  /** Width cap once this is a centred dialog rather than a sheet. Widen it for
   *  content that is genuinely wide, like the preview's five-day calendar. */
  desktopMaxWidth?: number
  /** Focus a task's primary field when supplied; otherwise focus Close. */
  initialFocusRef?: RefObject<HTMLElement | null>
}) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Close is named explicitly rather than left to the hook's first-focusable
  // default, so inserting a control into the header cannot quietly move where a
  // sheet opens focused.
  useDialogChrome({
    open,
    onClose,
    dialogRef,
    overlayRef,
    initialFocusRef: initialFocusRef ?? closeRef,
    hidesMobileNav: true,
  })

  // iOS overlays the keyboard without resizing the page, so a sheet pinned to
  // the bottom of the layout viewport ends up behind the keyboard and Safari
  // scrolls it to an arbitrary spot. Track the VISIBLE viewport instead: the
  // overlay covers exactly what the student can see, keyboard excluded.
  useEffect(() => {
    const viewport = typeof window === "undefined" ? undefined : window.visualViewport
    const overlay = overlayRef.current
    if (!open || !viewport || !overlay) return
    const fit = () => {
      overlay.style.setProperty("--sheet-vh", `${viewport.height}px`)
      overlay.style.setProperty("--sheet-top", `${viewport.offsetTop}px`)
    }
    fit()
    viewport.addEventListener("resize", fit)
    viewport.addEventListener("scroll", fit)
    return () => {
      viewport.removeEventListener("resize", fit)
      viewport.removeEventListener("scroll", fit)
    }
  }, [open])

  if (!open || typeof document === "undefined") return null

  return createPortal(
    <div
      ref={overlayRef}
      role="presentation"
      className="atlas-sheet-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        display: "flex",
        background: "rgba(0,0,0,0.45)",
      }}
    >
      {/* A sheet on a phone, a centred dialog on a laptop. Gated in CSS rather
          than on useIsMobile so the first paint cannot show the wrong one, the
          same reason the mobile nav is media-gated. Anchoring to the bottom edge
          at full width on a wide screen strands the content in one corner and
          wastes the space the desktop actually has. */}
      <style>{`
        .atlas-sheet-overlay { align-items: center; justify-content: center; padding: 24px; }
        .atlas-sheet-panel {
          max-width: ${desktopMaxWidth}px;
          border-radius: 16px;
          padding-bottom: 0;
        }
        @media (max-width: 767px) {
          .atlas-sheet-overlay {
            align-items: flex-end;
            justify-content: stretch;
            padding: 0;
            bottom: auto !important;
            top: var(--sheet-top, 0px) !important;
            height: var(--sheet-vh, 100dvh);
          }
          .atlas-sheet-panel {
            max-width: none;
            border-radius: 16px 16px 0 0;
            border-bottom-width: 0;
            padding-bottom: env(safe-area-inset-bottom);
          }
        }
      `}</style>
      <section
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-label={title}
        className="atlas-sheet-panel"
        style={{
          width: "100%",
          maxHeight: "calc(var(--sheet-vh, 100dvh) * 0.9)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          border: `1px solid ${t.border}`,
          background: t.bgRaised,
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 16px",
            borderBottom: `1px solid ${t.border}`,
          }}
        >
          <h2 style={{ margin: 0, color: t.textPri, fontSize: 14, fontWeight: 800 }}>{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            style={{ border: 0, background: "transparent", color: t.textSec, padding: 5 }}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div style={{ minHeight: 0, overflowY: "auto" }}>{children}</div>
        {footer && (
          <footer style={{ borderTop: `1px solid ${t.border}`, padding: 12, background: t.bgRaised }}>
            {footer}
          </footer>
        )}
      </section>
    </div>,
    document.body,
  )
}
