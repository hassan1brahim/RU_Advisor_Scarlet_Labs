"use client"

import { PlanTab } from "@/atlas/components/plan-tab"
import { useDark } from "@/atlas/hooks/use-dark"
import { useCompletedCourses, useSession } from "@/atlas/lib/api"

import { DnImport } from "./dn-import"
import { PlannerHeader } from "./header"

export default function PlannerPage() {
  const { t } = useDark()
  const { data: session, isPending } = useSession()
  const { data: completed, isPending: completedPending } = useCompletedCourses(!!session)
  const ready = !!session?.major && (completed?.length ?? 0) > 0

  return (
    <div style={{ minHeight: "100vh", background: t.bg }}>
      <PlannerHeader active="plan" canStartOver={ready} />
      {isPending || (session && completedPending) ? null : ready ? (
        <div style={{ padding: "0 24px 40px" }}>
          <PlanTab />
        </div>
      ) : (
        <DnImport />
      )}
    </div>
  )
}
