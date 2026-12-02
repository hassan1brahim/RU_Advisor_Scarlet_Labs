"use client"

import { Tip } from "@/atlas/components/ui/tooltip"
import { coreCodeName } from "@/atlas/lib/core-codes"
import type { AppTheme } from "@/atlas/lib/theme"

/** One pill per core code ("CCD", "WCd"); hover or tap shows the full name. Renders nothing without codes. */
export function CoreCodeChips({ t, codes }: { t: AppTheme; codes?: string[] | null }) {
  if (!codes?.length) return null
  return (
    <>
      {codes.map((code) => (
        <Tip key={code} t={t} content={`Core: ${coreCodeName(code)}`} tapToggle>
          <button
            type="button"
            aria-label={`Core code ${code}: ${coreCodeName(code)}`}
            // Chips sit inside clickable cards; a tap should explain the code, not open the card.
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              border: `1px solid ${t.border}`,
              borderRadius: 20,
              background: t.surfaceHov,
              color: t.textSec,
              fontFamily: t.mono,
              fontSize: 10,
              fontWeight: 700,
              padding: "2px 7px",
              cursor: "help",
              outline: "none",
            }}
          >
            {code}
          </button>
        </Tip>
      ))}
    </>
  )
}
