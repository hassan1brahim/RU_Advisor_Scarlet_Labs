import { ApiError } from "@/atlas/lib/api"

/**
 * The message to show a user for a failure, given a caller-supplied fallback.
 *
 * Four surfaces had grown their own version of this, each with a different
 * fallback and a different idea of which error types carry a usable message.
 * The extraction is the shared part; the fallback is NOT, and is deliberately
 * required rather than defaulted.
 *
 * "Could not save this mapping" tells a student more than "Something went
 * wrong", so a single generic default would have quietly thrown away the more
 * useful copy at every call site that had bothered to write it. Making the
 * argument mandatory means a new caller has to decide what its own failure
 * means instead of inheriting a shrug.
 *
 * An ApiError's message is the server's, already written for a user. Any other
 * Error's message is ours and may be an exception string, so it is used only
 * when it is non-empty, and never in place of a fallback the caller chose.
 */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim()) return error.message
  if (error instanceof Error && error.message.trim()) return error.message
  return fallback
}
