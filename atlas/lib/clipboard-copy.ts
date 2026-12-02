/**
 * Write text to the clipboard, and say whether it worked.
 *
 * `navigator.clipboard` only exists in a secure context. Over plain http — a
 * LAN device pass, or any non-HTTPS origin — it is `undefined`, so
 * `navigator.clipboard?.writeText(...)` silently evaluates to nothing: the
 * button appears to do nothing at all, which is exactly how "Copy index" was
 * reported. The `execCommand` fallback still works there.
 *
 * Callers MUST render the returned boolean. Reporting success unconditionally
 * is the same defect one level up — a copy that did not happen, announced as
 * "Copied".
 */
export async function writeClipboardText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through: permission denied, or the document wasn't focused.
  }

  if (typeof document === "undefined") return false
  try {
    const holder = document.createElement("textarea")
    holder.value = text
    // Off-screen but still selectable; `display: none` would not be.
    holder.setAttribute("readonly", "")
    holder.style.position = "fixed"
    holder.style.top = "-9999px"
    holder.style.opacity = "0"
    document.body.appendChild(holder)
    holder.select()
    holder.setSelectionRange(0, text.length)
    const ok = document.execCommand("copy")
    document.body.removeChild(holder)
    return ok
  } catch {
    return false
  }
}
