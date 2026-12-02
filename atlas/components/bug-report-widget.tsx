"use client"

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { Bug, ImagePlus, Loader2, X } from "lucide-react"
import { Button } from "@/atlas/components/ui/button"
import { Textarea } from "@/atlas/components/ui/textarea"
import { useSession } from "@/atlas/lib/api"
import { apiUrl } from "@/atlas/lib/api-base"

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024 // 5 MB
const ACCEPTED = ["image/png", "image/jpeg", "image/webp"]

type Status = "idle" | "submitting" | "done" | "error"

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

// ── Context ────────────────────────────────────────────────────────────────
// Lets any menu (desktop profile dropdown, mobile sheet, …) open the single
// shared dialog without each owning its own copy.

// Defaults to a no-op so a menu rendered outside the provider (e.g. in unit
// tests, or any future render path) degrades gracefully instead of crashing —
// the bug-report button is non-critical and must never take down the sidebar.
/** What a report is about, when filed from a requirement or course card. */
export interface BugReportTopic {
  kind: "requirement" | "course"
  id: string
  label: string
}

interface BugReportApi {
  open: () => void
  openAbout: (topic: BugReportTopic) => void
  signedIn: boolean
}

const BugReportContext = createContext<BugReportApi>({ open: () => {}, openAbout: () => {}, signedIn: false })

export function useBugReport() {
  return useContext(BugReportContext)
}

export function BugReportProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  // undefined = closed; null = plain report; a topic = "Report a problem" from a card.
  const [state, setState] = useState<BugReportTopic | null | undefined>(undefined)
  const api = useMemo<BugReportApi>(
    () => ({
      open: () => setState(null),
      openAbout: (topic) => setState(topic),
      signedIn: !!session,
    }),
    [session],
  )
  return (
    <BugReportContext.Provider value={api}>
      {children}
      {state !== undefined && <BugReportDialog topic={state} onClose={() => setState(undefined)} />}
    </BugReportContext.Provider>
  )
}

/** Small "Report a problem" link for a requirement or course. Hidden when signed out (reports need an account). */
export function ReportProblemLink({ topic, color }: { topic: BugReportTopic; color?: string }) {
  const { openAbout, signedIn } = useBugReport()
  if (!signedIn) return null
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        openAbout(topic)
      }}
      data-analytics-id={`report-problem-${topic.kind}`}
      style={{ padding: 0, border: 0, background: "transparent", color, fontSize: 11, textDecoration: "underline", cursor: "pointer" }}
      className={color ? undefined : "text-muted-foreground hover:text-foreground"}
    >
      Report a problem
    </button>
  )
}

// ── Dialog ─────────────────────────────────────────────────────────────────

function BugReportDialog({ topic, onClose }: { topic: BugReportTopic | null; onClose: () => void }) {
  const { data: session } = useSession()

  const [message, setMessage] = useState("")
  const [screenshot, setScreenshot] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>("idle")
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  async function attachFile(file: File | null | undefined) {
    if (!file) return
    if (!ACCEPTED.includes(file.type)) {
      setError("Screenshots must be PNG, JPEG, or WebP.")
      return
    }
    if (file.size > MAX_SCREENSHOT_BYTES) {
      setError("Screenshot is too large (max 5 MB).")
      return
    }
    setError(null)
    setScreenshot(await readAsDataUrl(file))
  }

  // Let users paste a screenshot straight from the clipboard.
  function onPaste(e: React.ClipboardEvent) {
    const img = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"))
    if (img) {
      e.preventDefault()
      void attachFile(img.getAsFile())
    }
  }

  async function submit() {
    if (!message.trim() || status === "submitting") return
    setStatus("submitting")
    setError(null)
    try {
      const res = await fetch(apiUrl("/api/bug-reports"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          message: message.trim(),
          pageUrl: window.location.href,
          userAgent: navigator.userAgent,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          screenshot: screenshot ?? undefined,
          ...(topic && { contextKind: topic.kind, contextId: topic.id, contextLabel: topic.label }),
        }),
      })
      if (!res.ok) throw new Error(`Request failed (${res.status})`)
      setStatus("done")
      setTimeout(onClose, 1600)
    } catch {
      setStatus("error")
      setError("Couldn't send your report. Please try again.")
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Bug className="h-4 w-4" /> {topic ? "Report a problem" : "Report a bug"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {status === "done" ? (
          <p className="py-6 text-center text-sm text-foreground">
            Thanks. Your report was sent. 🐛
          </p>
        ) : (
          <>
            {session?.email && (
              <p className="mb-3 text-xs text-muted-foreground">
                Reporting as <span className="text-foreground">{session.email}</span>
              </p>
            )}

            {topic && (
              <p className="mb-3 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                About this {topic.kind}: <span className="text-foreground">{topic.label}</span>
              </p>
            )}

            <Textarea
              autoFocus
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onPaste={onPaste}
              placeholder={topic ? "What looks wrong? What should it say?" : "What went wrong? What were you trying to do?"}
              className="min-h-28 resize-none"
              maxLength={5000}
            />

            {/* Screenshot attach / preview */}
            <div className="mt-3">
              {screenshot ? (
                <div className="flex items-center gap-3 rounded-md border border-border p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={screenshot}
                    alt="Screenshot preview"
                    className="h-12 w-12 rounded object-cover"
                  />
                  <span className="flex-1 text-xs text-muted-foreground">Screenshot attached</span>
                  <button
                    type="button"
                    onClick={() => setScreenshot(null)}
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="flex items-center gap-2 text-xs text-muted-foreground transition hover:text-foreground"
                >
                  <ImagePlus className="h-4 w-4" />
                  Attach a screenshot (or paste one)
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPTED.join(",")}
                className="hidden"
                onChange={(e) => void attachFile(e.target.files?.[0])}
              />
            </div>

            {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose} disabled={status === "submitting"}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={!message.trim() || status === "submitting"}>
                {status === "submitting" ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Sending…
                  </>
                ) : (
                  "Send report"
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
