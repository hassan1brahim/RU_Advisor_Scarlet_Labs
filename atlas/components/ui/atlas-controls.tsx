"use client"
import * as SelectPrimitive from "@radix-ui/react-select"
import { m } from "framer-motion"
import { Check, ChevronDown } from "lucide-react"

import type { AppTheme } from "@/atlas/lib/theme"
const EASE = { duration: 0.18, ease: "easeOut" } as const
const EMPTY_SELECT_VALUE = "__atlas_empty__"

interface AtlasOption {
  value: string
  label: string
  meta?: string
}

export function AtlasSelect({
  t,
  value,
  onValueChange,
  options,
  placeholder,
  width = "auto",
  disabled,
  ariaLabel,
}: {
  t: AppTheme
  value: string
  onValueChange: (value: string) => void
  options: AtlasOption[]
  placeholder?: string
  width?: number | string
  disabled?: boolean
  ariaLabel?: string
}) {
  const internalValue = value === "" ? EMPTY_SELECT_VALUE : value
  return (
    <SelectPrimitive.Root
      value={internalValue}
      onValueChange={(next) => onValueChange(next === EMPTY_SELECT_VALUE ? "" : next)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        style={{
          minHeight: 44,
          width,
          maxWidth: "100%",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          borderRadius: 999,
          border: `1px solid ${t.borderMed}`,
          background: t.surface,
          color: value ? t.textPri : t.textMuted,
          padding: "0 12px 0 14px",
          fontFamily: t.sans,
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: 0,
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.55 : 1,
          outline: "none",
          boxShadow: "0 8px 20px rgba(0,0,0,0.10)",
        }}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown size={15} style={{ color: t.textMuted, flexShrink: 0 }} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={7}
          asChild
        >
          <m.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={EASE}
            style={{
              zIndex: 120,
              minWidth: "var(--radix-select-trigger-width)",
              maxHeight: "min(320px, var(--radix-select-content-available-height))",
              overflow: "hidden",
              borderRadius: 10,
              border: `1px solid ${t.borderMed}`,
              background: t.bgRaised,
              boxShadow: "0 16px 36px rgba(0,0,0,0.22)",
              fontFamily: t.sans,
              color: t.textPri,
            }}
          >
            <SelectPrimitive.Viewport style={{ padding: 5, maxHeight: 312, overflowY: "auto" }}>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value === "" ? EMPTY_SELECT_VALUE : option.value}
                  style={{
                    minHeight: 40,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 7,
                    padding: "0 30px 0 10px",
                    position: "relative",
                    cursor: "pointer",
                    outline: "none",
                    userSelect: "none",
                    fontSize: 12,
                    fontWeight: option.value === value ? 800 : 600,
                    color: option.value === value ? t.textPri : t.textSec,
                    background: option.value === value ? t.accentBg : "transparent",
                  }}
                >
                  <SelectPrimitive.ItemText>
                    <span>{option.label}</span>
                    {option.meta && (
                      <span style={{ marginLeft: 7, color: t.textMuted, fontFamily: t.mono, fontWeight: 600 }}>
                        {option.meta}
                      </span>
                    )}
                  </SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator
                    style={{
                      position: "absolute",
                      right: 9,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: t.accent,
                      display: "flex",
                    }}
                  >
                    <Check size={14} />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </m.div>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

export function AtlasButton({
  t,
  children,
  onClick,
  disabled,
  variant = "primary",
  fullWidth,
  type = "button",
}: {
  t: AppTheme
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  variant?: "primary" | "secondary" | "ghost" | "danger"
  fullWidth?: boolean
  type?: "button" | "submit" | "reset"
}) {
  const primary = variant === "primary"
  const danger = variant === "danger"
  const ghost = variant === "ghost"
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        minHeight: 44,
        width: fullWidth ? "100%" : "auto",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        borderRadius: 999,
        border: ghost ? "none" : `1px solid ${primary ? t.accent : danger ? t.red : t.borderMed}`,
        background: primary ? t.accent : danger ? t.redBg : ghost ? "transparent" : t.surface,
        color: primary ? t.accentInk : danger ? t.red : ghost ? t.textSec : t.textPri,
        padding: "0 16px",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        fontFamily: t.sans,
        fontSize: 12,
        fontWeight: 800,
        letterSpacing: 0,
        boxShadow: primary ? "0 8px 20px rgba(0,0,0,0.12)" : "none",
        transition: "background 0.18s ease, border-color 0.18s ease, color 0.18s ease, opacity 0.18s ease",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  )
}

export function StatusBadge({
  t,
  tone,
  children,
}: {
  t: AppTheme
  tone: "success" | "danger" | "warning" | "info" | "planned" | "neutral"
  children: React.ReactNode
}) {
  const color =
    tone === "planned" ? t.blue :
    tone === "success" ? t.green :
    tone === "danger" ? t.red :
    tone === "warning" || tone === "info" ? t.amber :
    t.textSec
  const bg =
    tone === "planned" ? t.blueBg :
    tone === "success" ? t.greenBg :
    tone === "danger" ? t.redBg :
    tone === "warning" || tone === "info" ? t.amberBg :
    t.surface
  return (
    <span
      style={{
        minHeight: 24,
        display: "inline-flex",
        alignItems: "center",
        borderRadius: 999,
        border: `1px solid ${tone === "neutral" ? t.borderMed : color}`,
        background: bg,
        color,
        padding: "0 10px",
        fontFamily: t.sans,
        fontSize: 11,
        fontWeight: 800,
        letterSpacing: 0,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  )
}
