import { capture } from "@/atlas/lib/analytics"

export type PlanWriteAction = "add" | "move" | "remove"

export function capturePlanWrite(
  action: PlanWriteAction,
  stage: "attempted" | "succeeded" | "failed",
  properties: Record<string, unknown>,
) {
  const succeededEvent = {
    add: "plan_course_added",
    move: "plan_course_moved",
    remove: "plan_course_removed",
  }[action]
  const event =
    stage === "succeeded"
      ? succeededEvent
      : `plan_course_${action}_${stage}`
  capture(event, properties)
}
