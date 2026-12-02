"use client"

import { useState } from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import * as SelectPrimitive from "@radix-ui/react-select"
import { m } from "framer-motion"
import { Check, ChevronDown, Search, X } from "lucide-react"

import type { AppTheme } from "@/atlas/lib/theme"
import { Tip } from "@/atlas/components/ui/tooltip"

const SPRING = { type: "spring", stiffness: 380, damping: 32 } as const
const EASE = { duration: 0.18, ease: "easeOut" } as const
const EMPTY_SELECT_VALUE = "__atlas_empty__"

export interface AtlasOption {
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

export function SegmentedControl<T extends string>({
  t,
  items,
  value,
  onChange,
  layoutId,
  compact = false,
}: {
  t: AppTheme
  items: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  layoutId: string
  compact?: boolean
}) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: 4,
        borderRadius: 999,
        border: `1px solid ${t.border}`,
        background: t.surface,
        boxShadow: "0 8px 20px rgba(0,0,0,0.10)",
      }}
    >
      {items.map((item) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            aria-pressed={active}
            style={{
              position: "relative",
              minHeight: compact ? 36 : 40,
              minWidth: compact ? 54 : 74,
              border: "none",
              borderRadius: 999,
              background: "transparent",
              color: active ? t.textPri : t.textMuted,
              cursor: "pointer",
              padding: compact ? "0 10px" : "0 14px",
              fontFamily: t.sans,
              fontSize: compact ? 11 : 12,
              fontWeight: active ? 800 : 650,
              letterSpacing: 0,
              overflow: "hidden",
              whiteSpace: "nowrap",
            }}
          >
            {active && (
              <m.span
                layoutId={layoutId}
                transition={SPRING}
                style={{
                  position: "absolute",
                  inset: 2,
                  borderRadius: 999,
                  background: t.accentBg,
                  border: `1px solid ${t.borderMed}`,
                  zIndex: 0,
                }}
              />
            )}
            <span style={{ position: "relative", zIndex: 1 }}>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function FilterChip({
  t,
  label,
  active,
  disabled,
  tooltip,
  onClick,
}: {
  t: AppTheme
  label: string
  active: boolean
  disabled?: boolean
  tooltip?: string
  onClick: () => void
}) {
  const content = disabled ? "Sign in to use this filter" : tooltip
  const button = (
    <m.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.97 }}
      onClick={() => {
        if (!disabled) onClick()
      }}
      aria-disabled={disabled || undefined}
      style={{
        minHeight: 40,
        borderRadius: 999,
        border: `1px solid ${active ? t.accent : t.borderMed}`,
        background: active ? t.accentBg : t.surface,
        color: active ? t.accent : t.textSec,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.42 : 1,
        padding: "0 14px",
        fontFamily: t.sans,
        fontSize: 12,
        fontWeight: active ? 800 : 650,
        letterSpacing: 0,
        boxShadow: active ? "0 8px 20px rgba(0,0,0,0.10)" : "none",
        transition: "color 0.18s ease, background 0.18s ease, border-color 0.18s ease, opacity 0.18s ease",
      }}
    >
      {label}
    </m.button>
  )

  return content ? (
    <Tip t={t} content={content}>
      {button}
    </Tip>
  ) : button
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

export function AtlasTextInput({
  t,
  value,
  onChange,
  placeholder,
  type = "text",
  invalid,
  mono,
  width = "100%",
  disabled,
  ariaLabel,
  onFocus,
  onKeyDown,
  paddingRight,
  inputMode,
  autoCapitalize,
  autoCorrect,
  autoComplete,
  enterKeyHint,
  inputRef,
  maxLength,
}: {
  t: AppTheme
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  invalid?: boolean
  mono?: boolean
  width?: number | string
  disabled?: boolean
  ariaLabel?: string
  onFocus?: () => void
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>
  /** Extra right padding so overlaid controls (e.g. a clear button) don't sit on top of long text. */
  paddingRight?: number
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  autoCapitalize?: string
  autoCorrect?: string
  autoComplete?: string
  enterKeyHint?: React.HTMLAttributes<HTMLInputElement>["enterKeyHint"]
  inputRef?: React.Ref<HTMLInputElement>
  maxLength?: number
}) {
  return (
    <input
      ref={inputRef}
      type={type}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      inputMode={inputMode}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      autoComplete={autoComplete}
      enterKeyHint={enterKeyHint}
      maxLength={maxLength}
      style={{
        width,
        minHeight: 44,
        borderRadius: 10,
        border: `1px solid ${invalid ? t.red : t.borderMed}`,
        background: t.bg,
        color: t.textPri,
        padding: `0 ${paddingRight ?? 12}px 0 12px`,
        outline: "none",
        boxSizing: "border-box",
        fontFamily: mono ? t.mono : t.sans,
        fontSize: 12,
        fontWeight: 650,
        letterSpacing: 0,
        opacity: disabled ? 0.6 : 1,
        transition: "border-color 0.18s ease, background 0.18s ease",
      }}
    />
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

export function AtlasCheckboxRow({
  t,
  checked,
  onCheckedChange,
  label,
  compact,
}: {
  t: AppTheme
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: React.ReactNode
  compact?: boolean
}) {
  return (
    <label
      style={{
        minHeight: compact ? 32 : 36,
        display: "flex",
        alignItems: "center",
        gap: 10,
        cursor: "pointer",
        fontFamily: t.sans,
        fontSize: compact ? 11 : 12,
        color: checked ? t.textSec : t.textMuted,
        lineHeight: 1.3,
      }}
    >
      <AtlasCheckboxBox t={t} checked={checked} onCheckedChange={onCheckedChange} />
      <span>{label}</span>
    </label>
  )
}

export function AtlasCheckboxBox({
  t,
  checked,
  onCheckedChange,
}: {
  t: AppTheme
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <CheckboxPrimitive.Root
      checked={checked}
      onCheckedChange={(value) => onCheckedChange(value === true)}
      style={{
        width: 20,
        height: 20,
        borderRadius: 5,
        border: `1px solid ${checked ? t.accent : t.borderMed}`,
        background: checked ? t.accent : t.surface,
        color: t.accentInk,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        cursor: "pointer",
        outline: "none",
        padding: 0,
        transition: "background 0.18s ease, border-color 0.18s ease",
      }}
    >
      <CheckboxPrimitive.Indicator style={{ display: "flex" }}>
        <Check size={12} strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export function AtlasCombobox({
  t,
  selected,
  query,
  onQueryChange,
  onSelect,
  onClear,
  options,
  placeholder,
  emptyLabel,
}: {
  t: AppTheme
  selected: AtlasOption | null
  query: string
  onQueryChange: (value: string) => void
  onSelect: (option: AtlasOption) => void
  onClear: () => void
  options: AtlasOption[]
  placeholder: string
  emptyLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const shown = options.slice(0, 40)

  if (selected) {
    const selectedLabel = (
      <>
        {selected.label}
        {selected.meta && <span style={{ marginLeft: 7, color: t.textMuted, fontFamily: t.mono, fontWeight: 700 }}>{selected.meta}</span>}
      </>
    )
    return (
      <div
        style={{
          minHeight: 44,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 10px 0 13px",
          borderRadius: 10,
          border: `1px solid ${t.accent}`,
          background: t.accentBg,
          boxShadow: "0 8px 20px rgba(0,0,0,0.10)",
        }}
      >
        <Tip t={t} content={selected.label} side="bottom" align="start">
          <span
            style={{
              minWidth: 0,
              flex: 1,
              fontSize: 12,
              color: t.textPri,
              fontWeight: 800,
              // Show the full degree name across up to two lines, then ellipsize,
              // instead of cutting it off on one line.
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              overflowWrap: "anywhere",
              lineHeight: 1.3,
            }}
          >
            {selectedLabel}
          </span>
        </Tip>
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear selection"
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            border: "none",
            background: "transparent",
            color: t.textMuted,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  return (
    <div style={{ position: "relative" }}>
      <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: t.textMuted, pointerEvents: "none" }} />
      <input
        type="text"
        placeholder={placeholder}
        value={query}
        onChange={(e) => { onQueryChange(e.target.value); setOpen(true); setHighlight(-1) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setOpen(true)
            setHighlight((h) => Math.min(h + 1, shown.length - 1))
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setHighlight((h) => Math.max(h - 1, 0))
          } else if (e.key === "Enter") {
            if (open && highlight >= 0 && shown[highlight]) {
              e.preventDefault()
              onSelect(shown[highlight])
              onQueryChange("")
              setOpen(false)
            }
          } else if (e.key === "Escape") {
            setOpen(false)
            setHighlight(-1)
          }
        }}
        style={{
          width: "100%",
          minHeight: 44,
          padding: "0 12px 0 36px",
          borderRadius: 10,
          border: `1px solid ${t.borderMed}`,
          background: t.bg,
          color: t.textPri,
          fontFamily: t.sans,
          fontSize: 12,
          fontWeight: 650,
          letterSpacing: 0,
          outline: "none",
          boxSizing: "border-box",
          transition: "border-color 0.18s ease, background 0.18s ease",
        }}
      />
      {open && (
        <m.div
          initial={{ opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={EASE}
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            right: 0,
            zIndex: 80,
            background: t.bgRaised,
            border: `1px solid ${t.borderMed}`,
            borderRadius: 10,
            boxShadow: "0 16px 36px rgba(0,0,0,0.22)",
            maxHeight: 260,
            overflowY: "auto",
            padding: 5,
          }}
        >
          {shown.length > 0 ? shown.map((option, i) => (
            <button
              key={option.value}
              type="button"
              onMouseDown={() => {
                onSelect(option)
                onQueryChange("")
                setOpen(false)
              }}
              onMouseEnter={() => setHighlight(i)}
              style={{
                width: "100%",
                minHeight: 34,
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 12,
                border: "none",
                borderRadius: 7,
                background: i === highlight ? t.surfaceHov : "transparent",
                color: t.textPri,
                cursor: "pointer",
                textAlign: "left",
                padding: "7px 10px",
                fontFamily: t.sans,
                fontSize: 12,
                fontWeight: 650,
              }}
            >
              {/* Wrap long labels (degree names run long) so the full text is
                  readable instead of ellipsized. */}
              <span style={{ flex: 1, minWidth: 0, whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>{option.label}</span>
              {/* The meta must be able to lose a fight with the label. Left
                  unshrinkable, one long unbroken code took the whole row, the
                  label collapsed to a single character wide, and `anywhere`
                  then broke it one letter per line. */}
              {option.meta && (
                <span
                  title={option.meta}
                  style={{
                    flexShrink: 1,
                    minWidth: 0,
                    maxWidth: "45%",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    color: t.textMuted,
                    fontFamily: t.mono,
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    lineHeight: 1.35,
                  }}
                >
                  {option.meta}
                </span>
              )}
            </button>
          )) : (
            <div style={{ padding: "9px 10px", color: t.textMuted, fontSize: 12 }}>
              {emptyLabel ?? "No matches"}
            </div>
          )}
        </m.div>
      )}
    </div>
  )
}
