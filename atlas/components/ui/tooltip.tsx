"use client"

import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from "react"

import type { AppTheme } from "@/atlas/lib/theme"

interface TipProps {
  t: AppTheme
  content: ReactNode
  children: ReactElement
  side?: "top" | "right" | "bottom" | "left"
  align?: "start" | "center" | "end"
  /**
   * Also reveal on tap. Hover/focus tooltips never open on touch, so for info
   * affordances (e.g. the SIRS badge) we fall back to a tap-toggled popover on
   * coarse-pointer devices. Leave off for actionable controls whose tap already
   * does something visible (e.g. filter chips).
   */
  tapToggle?: boolean
}

/** Shared bubble styling so the hover tooltip and the touch popover look alike.
 * No border — the drop-shadow filter defines the edge for the box *and* the
 * arrow (a CSS border can't follow the arrow), so the two never look detached. */
function bubbleStyle(t: AppTheme): CSSProperties {
  return {
    zIndex: 200,
    maxWidth: 240,
    borderRadius: 8,
    background: t.bgRaised,
    color: t.textPri,
    filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.20)) drop-shadow(0 1px 2px rgba(0,0,0,0.16))",
    padding: "6px 9px",
    fontFamily: t.sans,
    fontSize: 12,
    lineHeight: 1.4,
  }
}

/** True on touch / no-hover devices (re-evaluated if the capability changes). */
function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia("(hover: none)")
    setCoarse(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setCoarse(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])
  return coarse
}

export function Tip({ t, content, children, side = "top", align = "center", tapToggle = false }: TipProps) {
  const coarse = useCoarsePointer()
  if (!content) return children

  // Touch device + an info affordance → tap-toggled popover (native open/close,
  // outside-tap + Escape dismissal). Don't steal focus into the bubble.
  if (tapToggle && coarse) {
    return (
      <PopoverPrimitive.Root>
        <PopoverPrimitive.Trigger asChild>{children}</PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            side={side}
            align={align}
            sideOffset={6}
            collisionPadding={12}
            onOpenAutoFocus={(e) => e.preventDefault()}
            style={bubbleStyle(t)}
          >
            {content}
            <PopoverPrimitive.Arrow width={10} height={5} style={{ fill: t.bgRaised }} />
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    )
  }

  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          align={align}
          sideOffset={6}
          collisionPadding={12}
          style={bubbleStyle(t)}
        >
          {content}
          <TooltipPrimitive.Arrow width={10} height={5} style={{ fill: t.bgRaised }} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}
