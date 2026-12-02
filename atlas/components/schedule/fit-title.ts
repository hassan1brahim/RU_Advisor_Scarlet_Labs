"use client"

import { useEffect, useState, type RefObject } from "react"

const TITLE_SIZES = [10, 9.5, 9, 8.5, 8, 7.5, 7]
export const TITLE_MIN_SIZE = TITLE_SIZES[TITLE_SIZES.length - 1]
export const TITLE_MAX_SIZE = TITLE_SIZES[0]

// Names like "Marx,Nietzsche,Freud" have no space to wrap at, so a comma or
// slash gets a zero-width break after it. Hyphens already break on their own.
const BREAK_AFTER = /([,/&])(?=\S)/g

/** The title as rendered: breakable after punctuation, never inside a word. */
export function breakableTitle(title: string): string {
  return title.replace(BREAK_AFTER, "$1\u200b")
}

/** A room line only when the block is tall enough to show it whole; a
 *  55-minute class has space for its name and time, not a third line. */
export const MIN_HEIGHT_FOR_ROOM = 70

let measureCtx: CanvasRenderingContext2D | null | undefined

/**
 * Largest bold title size at which no single word is wider than `width`, so a
 * course name is shrunk to fit rather than ever broken mid-word. `null` when
 * even the smallest size cannot fit a word, or the column is not measured yet:
 * the caller should show something shorter instead.
 */
export function fitTitleSize(title: string, width: number, fontFamily: string): number | null {
  if (measureCtx === undefined) measureCtx = document.createElement("canvas").getContext("2d")
  const ctx = measureCtx
  // No canvas to measure with: keep the full size and let keep-all clip.
  if (!ctx) return TITLE_MAX_SIZE
  if (width <= 0 || !fontFamily) return null
  // The pieces a line can break between: spaces, the punctuation breaks
  // above, and hyphens.
  const words = breakableTitle(title).split(/[\s\u200b]+|(?<=-)/).filter(Boolean)
  for (const size of TITLE_SIZES) {
    ctx.font = `700 ${size}px ${fontFamily}`
    if (words.every((word) => ctx.measureText(word).width <= width)) return size
  }
  return null
}

/**
 * The width of one day column and the font the grid renders in, re-measured
 * on resize and once web fonts load (measuring the fallback font would
 * under-size every title).
 */
export function useDayColumnMetrics(
  gridRef: RefObject<HTMLElement | null>,
  { enabled, gutterWidth, dayCount }: { enabled: boolean; gutterWidth: number; dayCount: number },
) {
  const [dayWidth, setDayWidth] = useState(0)
  const [fontFamily, setFontFamily] = useState("")
  useEffect(() => {
    const grid = gridRef.current
    if (!enabled || !grid) return
    const measure = () => {
      setDayWidth((grid.clientWidth - gutterWidth) / dayCount)
      setFontFamily(getComputedStyle(grid).fontFamily)
    }
    measure()
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure)
    observer?.observe(grid)
    document.fonts?.ready.then(measure)
    return () => observer?.disconnect()
  }, [gridRef, enabled, gutterWidth, dayCount])
  return { dayWidth, fontFamily }
}
