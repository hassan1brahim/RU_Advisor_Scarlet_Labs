"use client"

import { useEffect, useRef, type RefObject } from "react"

/**
 * The behaviour every dialog in Atlas needs, and which only `BottomSheet` had:
 * initial focus, a Tab trap, focus restoration, Escape, scroll lock, and an
 * inert background.
 *
 * Extracted from `BottomSheet` verbatim rather than written fresh, so that
 * sheet's existing accessibility tests are the equivalence proof for the
 * extraction. Geometry deliberately stays with each caller: the shared piece is
 * the behaviour, not the chrome. Six overlays asserted `aria-modal="true"` while
 * leaving the page behind them focusable, which is an untrue promise to a screen
 * reader rather than cosmetic drift, and two of them had no Escape key at all.
 */

const OPEN_DIALOG_COUNT = "atlasBottomSheetCount"

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function markDialogOpen() {
  const count = Number.parseInt(document.body.dataset[OPEN_DIALOG_COUNT] ?? "0", 10) + 1
  document.body.dataset[OPEN_DIALOG_COUNT] = String(count)
  document.body.classList.add("atlas-bottom-sheet-open")
}

function markDialogClosed() {
  const count = Math.max(0, Number.parseInt(document.body.dataset[OPEN_DIALOG_COUNT] ?? "1", 10) - 1)
  if (count === 0) {
    delete document.body.dataset[OPEN_DIALOG_COUNT]
    document.body.classList.remove("atlas-bottom-sheet-open")
  } else {
    document.body.dataset[OPEN_DIALOG_COUNT] = String(count)
  }
}

export function useDialogChrome({
  open,
  onClose,
  dialogRef,
  overlayRef,
  initialFocusRef,
  closeOnEscape = true,
  lockScroll = true,
  inertBackground = true,
  hidesMobileNav = false,
}: {
  open: boolean
  onClose: () => void
  /** The panel to trap focus inside. */
  dialogRef: RefObject<HTMLElement | null>
  /** The direct `<body>` child to leave reachable while the rest goes inert.
   *  Required for `inertBackground`: without it the dialog's own ancestors are
   *  inerted along with everything else, which disables the dialog. */
  overlayRef?: RefObject<HTMLElement | null>
  /** Focus a task's primary field when supplied; otherwise the first focusable
   *  element in the panel, which is the close button in every current caller. */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Opt out for a surface that must be acknowledged rather than dismissed. */
  closeOnEscape?: boolean
  lockScroll?: boolean
  /** Only safe when `overlayRef` is a direct child of `<body>`, i.e. when the
   *  caller portals. An overlay rendered inside the tab shell must pass false. */
  inertBackground?: boolean
  /** Adds the body class that hides the mobile bottom nav. Off by default so
   *  adopting this hook cannot change which overlays hide the nav. */
  hidesMobileNav?: boolean
}) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    const previousOverflow = document.body.style.overflow
    if (lockScroll) document.body.style.overflow = "hidden"
    if (hidesMobileNav) markDialogOpen()

    const hiddenSiblings =
      inertBackground && overlayRef
        ? Array.from(document.body.children)
            .filter(
              (element): element is HTMLElement =>
                element instanceof HTMLElement && element !== overlayRef.current,
            )
            .map((element) => ({
              element,
              inert: element.inert,
              ariaHidden: element.getAttribute("aria-hidden"),
            }))
        : []
    for (const { element } of hiddenSiblings) {
      element.inert = true
      element.setAttribute("aria-hidden", "true")
    }

    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
    ;(initialFocusRef?.current ?? firstFocusable ?? dialogRef.current)?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && closeOnEscape) {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== "Tab" || !dialogRef.current) return
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      )
      if (focusable.length === 0) {
        event.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener("keydown", onKeyDown)

    return () => {
      if (lockScroll) document.body.style.overflow = previousOverflow
      if (hidesMobileNav) markDialogClosed()
      window.removeEventListener("keydown", onKeyDown)
      for (const { element, inert, ariaHidden } of hiddenSiblings) {
        element.inert = inert
        if (ariaHidden === null) element.removeAttribute("aria-hidden")
        else element.setAttribute("aria-hidden", ariaHidden)
      }
      previouslyFocused?.focus()
    }
  }, [
    closeOnEscape,
    dialogRef,
    hidesMobileNav,
    inertBackground,
    initialFocusRef,
    lockScroll,
    open,
    overlayRef,
  ])
}
