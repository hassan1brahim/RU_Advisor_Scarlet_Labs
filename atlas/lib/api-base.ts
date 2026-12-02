// The planner's advisor panel streams from RU Advisor's own route, on the same origin.
export const ADVISOR_STREAM_ORIGIN = "same-origin"

export function advisorStreamUrl(path: string): string {
  return `/api/engine${path.startsWith("/") ? path : `/${path}`}`
}
