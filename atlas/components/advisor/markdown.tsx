"use client"

import type { CSSProperties, ReactNode } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import type { AppTheme } from "@/atlas/lib/theme"
import { CourseTableCards } from "./course-table-cards"
import { courseCodesFromTable, type HastNode } from "./markdown-detect"

/**
 * Themed markdown renderer for advisor answers. Uses react-markdown + remark-gfm
 * so the model's GFM output renders properly — tables, numbered lists,
 * blockquotes (the "double-check" callout), inline code, links — instead of
 * leaking raw `| … |` / `>` syntax as plain text.
 *
 * Course tables get special treatment: a markdown table whose rows are keyed by
 * course codes is rendered as a stack of hydrated course cards (titles, seats,
 * ratings, hover details) rather than a dense table — see the `table` override.
 *
 * Safety: NO `rehype-raw`, so raw HTML in model output stays inert — react-markdown
 * never uses `dangerouslySetInnerHTML` here.
 */
export function AdvisorMarkdown({ content, t, isMobile }: { content: string; t: AppTheme; isMobile: boolean }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={buildComponents(t, isMobile)}>
      {content}
    </ReactMarkdown>
  )
}

// --- themed element map -----------------------------------------------------

function buildComponents(t: AppTheme, isMobile: boolean): Components {
  const cell: CSSProperties = {
    border: `1px solid ${t.border}`,
    padding: "6px 10px",
    fontSize: 13,
    lineHeight: 1.45,
    textAlign: "left",
    verticalAlign: "top",
    color: t.textPri,
  }

  return {
    p: ({ children }) => (
      <p style={{ fontSize: 14, lineHeight: 1.55, margin: "0 0 8px", color: t.textPri }}>{children}</p>
    ),
    strong: ({ children }) => <strong style={{ fontWeight: 700, color: t.textPri }}>{children}</strong>,
    em: ({ children }) => <em style={{ fontStyle: "italic" }}>{children}</em>,
    del: ({ children }) => <del style={{ opacity: 0.6 }}>{children}</del>,
    a: ({ href, children }) => (
      <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: t.accent, textDecoration: "underline" }}>
        {children}
      </a>
    ),
    h1: heading(t),
    h2: heading(t),
    h3: heading(t),
    h4: heading(t),
    h5: heading(t),
    h6: heading(t),
    ul: ({ children }) => (
      <ul style={{ margin: "4px 0 10px", paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol style={{ margin: "4px 0 10px", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
        {children}
      </ol>
    ),
    li: ({ children }) => <li style={{ fontSize: 14, lineHeight: 1.5, color: t.textPri }}>{children}</li>,
    blockquote: ({ children }) => (
      <blockquote
        style={{
          margin: "8px 0 10px",
          padding: "8px 12px",
          borderLeft: `3px solid ${t.accent}`,
          background: t.accentBg,
          borderRadius: 6,
          color: t.textPri,
          fontSize: 14,
          lineHeight: 1.5,
        }}
      >
        {children}
      </blockquote>
    ),
    hr: () => <hr style={{ border: "none", borderTop: `1px solid ${t.border}`, margin: "12px 0" }} />,
    code: ({ children, className }) => {
      const isBlock = typeof className === "string" && className.includes("language-")
      if (isBlock) return <code style={{ fontFamily: t.mono, fontSize: 12.5, color: t.textPri }}>{children}</code>
      return (
        <code
          style={{
            fontFamily: t.mono,
            fontSize: 12.5,
            background: t.surfaceAlt,
            border: `1px solid ${t.border}`,
            borderRadius: 4,
            padding: "1px 5px",
            color: t.textPri,
          }}
        >
          {children}
        </code>
      )
    },
    pre: ({ children }) => (
      <pre
        style={{
          margin: "6px 0 10px",
          padding: "10px 12px",
          background: t.surface,
          border: `1px solid ${t.border}`,
          borderRadius: 8,
          overflowX: "auto",
          fontSize: 12.5,
          lineHeight: 1.5,
        }}
      >
        {children}
      </pre>
    ),
    // A course table → hydrated course cards; any other table → a styled table.
    table: ({ node, children }) => {
      const codes = node ? courseCodesFromTable(node as HastNode) : null
      if (codes && codes.length) return <CourseTableCards codes={codes} t={t} isMobile={isMobile} />
      return (
        <div style={{ margin: "8px 0 12px", overflowX: "auto" }}>
          <table
            style={{
              borderCollapse: "collapse",
              width: "100%",
              border: `1px solid ${t.border}`,
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            {children}
          </table>
        </div>
      )
    },
    thead: ({ children }) => <thead style={{ background: t.surfaceAlt }}>{children}</thead>,
    tr: ({ children }) => <tr>{children}</tr>,
    th: ({ children }) => <th style={{ ...cell, fontWeight: 700, color: t.textSec }}>{children}</th>,
    td: ({ children }) => <td style={cell}>{children}</td>,
  }
}

function heading(t: AppTheme) {
  return ({ children }: { children?: ReactNode }) => (
    <div
      style={{
        fontSize: 11,
        fontWeight: 700,
        color: t.textSec,
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        margin: "12px 0 6px",
      }}
    >
      {children}
    </div>
  )
}
