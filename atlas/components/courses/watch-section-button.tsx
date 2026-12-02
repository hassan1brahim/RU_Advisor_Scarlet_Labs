"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAddMonitor, useMonitors, useSession } from "@/atlas/lib/api"
import type { AppTheme } from "@/atlas/lib/theme"
import type { SemesterSelection } from "@/atlas/lib/types"
import { capture, durationBucket } from "@/atlas/lib/analytics"
import { formatIndexNumber } from "@/atlas/lib/course-format"
import { errorMessage } from "@/atlas/lib/error-message"
import { monitorFailureKind, monitorSemesterCategory } from "@/atlas/lib/monitor-analytics"
import { signInHref } from "@/atlas/lib/sign-in-href"

// Watch a closed section from where the student found it (#1037): 72 opened Monitor in 30 days, 3 made a watch.
export function WatchSectionButton({ indexNumber, semester, t }: { indexNumber: number; semester: SemesterSelection; t: AppTheme }) {
  const router = useRouter()
  const { data: session } = useSession()
  const { data: monitors } = useMonitors(semester)
  const addMonitor = useAddMonitor()
  const [note, setNote] = useState<string | null>(null)
  const index = formatIndexNumber(indexNumber)
  const watching = !!monitors?.some((m) => formatIndexNumber(m.index_number) === index)
  const eventProperties = { entry_method: "course_section", semester_category: monitorSemesterCategory(semester) }

  function watch() {
    if (watching || addMonitor.isPending || !index) return
    if (!session) {
      capture("monitor_create_blocked", { ...eventProperties, blocked_reason: "signed_out" })
      router.push(signInHref())
      return
    }
    const startedAt = Date.now()
    setNote(null)
    capture("monitor_create_attempted", eventProperties)
    addMonitor.mutate({ indexNumber: index, email: session.email, semester }, {
      onSuccess: (created) => {
        capture("monitor_create_succeeded", {
          ...eventProperties,
          result_classification: created.open_now ? "open_now" : "successfully_watching",
          duration_bucket: durationBucket(Date.now() - startedAt),
        })
        setNote(created.open_now ? "It just opened. Register on WebReg now." : `We'll email ${session.email} when a seat opens.`)
      },
      onError: (error) => {
        capture("monitor_create_failed", {
          ...eventProperties,
          failure_kind: monitorFailureKind(error),
          duration_bucket: durationBucket(Date.now() - startedAt),
        })
        setNote(errorMessage(error, "Couldn't start watching this section."))
      },
    })
  }

  const label = watching ? "✓ Watching" : addMonitor.isPending ? "Watching…" : "Watch for a seat"
  return (
    <>
      <button
        type="button"
        onClick={watch}
        disabled={watching || addMonitor.isPending}
        style={{
          fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
          color: watching ? t.green : t.accent,
          background: t.surface, border: `1px solid ${watching ? t.green : t.borderMed}`,
          borderRadius: 7, padding: "4px 10px", cursor: watching || addMonitor.isPending ? "default" : "pointer",
        }}
      >
        {label}
      </button>
      {note && <div role="status" style={{ flexBasis: "100%", textAlign: "right", fontSize: 11, color: addMonitor.isError ? t.red : t.textSec }}>{note}</div>}
    </>
  )
}
