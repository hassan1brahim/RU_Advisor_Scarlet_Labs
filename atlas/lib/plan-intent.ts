/**
 * Does this Advisor-tab message ask Atlas to build or edit a multi-semester
 * plan? Those move to the Plan tab panel, where Atlas can edit the board.
 * Section/time schedules stay in the Advisor tab.
 */

// "plan" uses that are not an academic plan.
const OTHER_PLANS = /\b(meal|payment|dining|health|insurance|phone|data|study|business|lesson|floor|plan b|game)\s*plans?\b|\bplan b\b/i

// Questions about the Plan tab itself, not requests to use it.
const ABOUT_THE_TAB = /^\s*(what|how|where|why|does|do|is|can i|could i)\b[^.?!]*\bplan (tab|page|board|feature)\b/i

const SCHEDULE = /\bschedules?\b|\bsections?\b|\btime ?table\b|\bclass times?\b/i

const PLAN_NOUN =
  /\b(make|build|create|draft|map out|lay out|write|give me|put together|set up|redo|rework|update|fix|finish|do)\b[^.?!]{0,60}\b(plan|roadmap)\b/i

const PLAN_VERB =
  /\bplan\s+(out\s+)?(my|the|all|out)?\s*(next|remaining|rest|future|upcoming|last|final|\d+|two|three|four|semesters?|years?|courses?|classes|degree|major|minor|path|way)\b/i

const HELP_PLAN = /\bhelp\s+(me\s+)?(to\s+)?plan\b/i

const EDIT_PLAN =
  /\b(add|put|move|remove|drop|take off|swap|place|schedule)\b[^.?!]{0,60}\b(to|on|in|into|from|off)\s+(my\s+|the\s+)?(degree\s+|academic\s+)?plan\b/i

const NAMED_PLAN = /\b(4|four|2|two|3|three)[- ]year plan\b|\b(degree|academic|graduation|semester[- ]by[- ]semester|multi[- ]semester|course) plan\b/i

export function isPlanRequest(message: string): boolean {
  const text = message.trim()
  if (!text || text.length > 600) return false
  if (OTHER_PLANS.test(text) || ABOUT_THE_TAB.test(text)) return false
  const mentionsPlan = PLAN_NOUN.test(text) || PLAN_VERB.test(text) || HELP_PLAN.test(text) || EDIT_PLAN.test(text) || NAMED_PLAN.test(text)
  if (!mentionsPlan) return false
  // A schedule request is about sections and times unless it clearly targets the plan.
  if (SCHEDULE.test(text) && !EDIT_PLAN.test(text) && !NAMED_PLAN.test(text) && !/\broadmap\b/i.test(text)) return false
  return true
}
