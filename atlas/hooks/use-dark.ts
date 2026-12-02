"use client"
import { useTheme } from "@/atlas/components/theme-provider"
import { useMemo } from "react"
import { makeTheme, AppTheme } from "@/atlas/lib/theme"

export function useDark(): { dark: boolean; t: AppTheme } {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  const t = useMemo(() => makeTheme(dark), [dark])
  return { dark, t }
}
