"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUp, Paperclip, Square, X } from "lucide-react"
import type { AppTheme } from "@/atlas/lib/theme"

// Reject oversized attachments before they hit the request (base64 inflates ~33%).
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export interface PromptInputBoxProps {
  value: string
  onValueChange: (value: string) => void
  /** Send the message. `image` is a base64 data URL when one is staged. */
  onSend: (message: string, image?: string) => void
  /** A run is in progress: the box stays typeable, the send button becomes Stop. */
  isLoading?: boolean
  onStop?: () => void
  /** Blocks *sending* while a run is in progress (the box stays typeable so the
   * student can compose their next message while the agent is still talking). */
  disabled?: boolean
  placeholder?: string
  /** Show the attach/paste affordance — only when a vision model is configured. */
  imagesEnabled?: boolean
  autoFocus?: boolean
  maxHeight?: number
  t: AppTheme
}

/**
 * The advisor's prompt box: a rounded, theme-aware composer with an autosizing
 * textarea, optional image attach (upload / paste / drag-drop), and a send button
 * that turns into a Stop while a run is in flight. Adapted from 21st.dev's
 * ai-prompt-box — wired to the app theme, text + image only.
 */
export function PromptInputBox({
  value,
  onValueChange,
  onSend,
  isLoading = false,
  onStop,
  disabled = false,
  placeholder = "Ask the advisor…",
  imagesEnabled = false,
  autoFocus = false,
  maxHeight = 200,
  t,
}: PromptInputBoxProps) {
  const [image, setImage] = useState<string | null>(null)
  const [imgError, setImgError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Grow the textarea with its content, up to maxHeight (then it scrolls).
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`
  }, [value, maxHeight])

  const loadFile = (file: File | null | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setImgError("Only image files are supported.")
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImgError("Image is too large (max 5 MB).")
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setImgError(null)
      setImage(reader.result as string)
    }
    reader.onerror = () => setImgError("Couldn't read that image.")
    reader.readAsDataURL(file)
  }

  const hasContent = !!value.trim() || !!image
  const canSend = !disabled && hasContent

  const submit = () => {
    if (!canSend) return
    onSend(value, image ?? undefined)
    setImage(null)
  }

  const accent = isLoading || canSend
  const borderColor = dragging || isLoading ? t.accent : t.borderMed

  return (
    <div
      onDragOver={imagesEnabled ? (e) => { e.preventDefault(); setDragging(true) } : undefined}
      onDragLeave={imagesEnabled ? (e) => { e.preventDefault(); setDragging(false) } : undefined}
      onDrop={imagesEnabled ? (e) => {
        e.preventDefault()
        setDragging(false)
        const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith("image/"))
        if (f) loadFile(f)
      } : undefined}
      style={{
        background: t.surface,
        border: `1px solid ${borderColor}`,
        borderRadius: 24,
        padding: 10,
        boxShadow: "0 8px 30px rgba(0,0,0,0.10)",
        transition: "border-color .2s",
        fontFamily: t.sans,
      }}
    >
      {image && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 2px 8px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt="attachment preview"
            style={{ height: 52, width: 52, objectFit: "cover", borderRadius: 20, border: `1px solid ${t.borderMed}` }}
          />
          <button
            onClick={() => setImage(null)}
            aria-label="Remove image"
            title="Remove image"
            style={{
              display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12,
              color: t.textSec, background: t.bgRaised, border: `1px solid ${t.border}`,
              borderRadius: 8, padding: "4px 8px", cursor: "pointer", fontFamily: t.sans,
            }}
          >
            <X size={12} /> Remove
          </button>
        </div>
      )}
      {imgError && <div style={{ fontSize: 11, color: t.red, padding: "0 2px 6px" }}>{imgError}</div>}

      <textarea
        ref={textareaRef}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onValueChange(e.target.value)}
        onPaste={imagesEnabled ? (e) => {
          const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"))
          if (item) { e.preventDefault(); loadFile(item.getAsFile()) }
        } : undefined}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={placeholder}
        rows={1}
        style={{
          width: "100%", resize: "none", border: "none", outline: "none",
          background: "transparent", color: t.textPri,
          fontSize: 15, lineHeight: 1.5, fontFamily: t.sans,
          padding: "6px 6px", minHeight: 28, maxHeight,
        }}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {imagesEnabled && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = "" }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                title="Attach an image"
                aria-label="Attach an image"
                style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  height: 40, width: 40, borderRadius: 999, border: "none",
                  background: "transparent", color: t.textSec, cursor: "pointer",
                }}
              >
                <Paperclip size={18} />
              </button>
            </>
          )}
        </div>

        <button
          onClick={() => { if (isLoading) onStop?.(); else submit() }}
          disabled={!isLoading && !canSend}
          aria-label={isLoading ? "Stop" : "Send"}
          title={isLoading ? "Stop" : "Send"}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            height: 40, width: 40, borderRadius: 999, border: "none",
            background: accent ? t.accent : t.surfaceAlt,
            color: accent ? t.accentInk : t.textMuted,
            cursor: accent ? "pointer" : "default",
            transition: "background .2s",
          }}
        >
          {isLoading ? <Square size={15} fill="currentColor" /> : <ArrowUp size={18} />}
        </button>
      </div>
    </div>
  )
}
