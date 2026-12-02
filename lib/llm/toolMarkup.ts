/** Sent on the last round, when tools are withheld, so the model answers instead of reaching for another tool. */
export const FINAL_ANSWER_NUDGE =
  "You've used up your tool calls for this question. Don't look anything else up: using only what the tools already returned above, give the student your best complete answer now.";

// DeepSeek writes its own tool-call markup as plain text when it wants a tool it no longer has.
const TOOL_MARKUP = /<\s*[｜|]+\s*DSML|<\s*\/?\s*(tool_calls?|function_calls|invoke)\b/i;

export function hasToolMarkup(text: string): boolean {
  return TOOL_MARKUP.test(text);
}
