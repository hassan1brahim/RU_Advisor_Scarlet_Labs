"use client"

import { useEffect, useState } from "react"

/**
 * The value, held still until it has stopped changing for `delayMs`.
 *
 * Feeding a raw input value straight into a query fires one request per
 * keystroke, and each response replaces the list with a DIFFERENT result set —
 * so a search that is going fine still reads as a list thrashing under the
 * cursor. Debouncing the query is what makes typing feel settled.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}
