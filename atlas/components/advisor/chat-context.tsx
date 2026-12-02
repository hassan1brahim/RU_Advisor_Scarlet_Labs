"use client"

import { createContext, useContext, useState, type Dispatch, type ReactNode, type SetStateAction } from "react"
import type { AdvisorRoadmap, AdvisorSchedule, ChatTurn, CourseFlag, RecommendedCourse } from "@/atlas/components/advisor/shared"

/** A rendered chat turn. Assistant turns may carry hydrated course cards, a
 * term-by-term roadmap board, and — when the turn was logged (student opted in)
 * — a turn id + the current rating. */
export type Turn = ChatTurn & {
  courses?: RecommendedCourse[]
  /** Verifier findings for this answer. Live-turn only: they are not stored on
   *  advisor_turns, so a turn restored from history carries none. */
  flags?: CourseFlag[]
  caughtDrafts?: string[]
  roadmap?: AdvisorRoadmap | null
  schedule?: AdvisorSchedule | null
  turnId?: number | null
  feedback?: 1 | -1 | 0
}

interface ChatState {
  turns: Turn[]
  setTurns: Dispatch<SetStateAction<Turn[]>>
  input: string
  setInput: Dispatch<SetStateAction<string>>
  pendingSubmit: boolean
  setPendingSubmit: Dispatch<SetStateAction<boolean>>
  /** The open chat session's id, or null for a not-yet-saved new chat. Lives
   *  here so the active session survives tab navigation. */
  activeConversationId: number | null
  setActiveConversationId: Dispatch<SetStateAction<number | null>>
  /** A plan request the Advisor tab handed to the Plan tab panel, sent there on arrival. */
  planHandoff: string | null
  setPlanHandoff: Dispatch<SetStateAction<string | null>>
}

const ChatContext = createContext<ChatState | null>(null)

/**
 * Holds the advisor conversation. Mounted in the persistent (tabs) layout so the
 * chat survives tab navigation — the AdvisorTab page component unmounts on every
 * route change, which would otherwise wipe its local chat state.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState("")
  const [pendingSubmit, setPendingSubmit] = useState(false)
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null)
  const [planHandoff, setPlanHandoff] = useState<string | null>(null)
  return (
    <ChatContext.Provider
      value={{ turns, setTurns, input, setInput, pendingSubmit, setPendingSubmit, activeConversationId, setActiveConversationId, planHandoff, setPlanHandoff }}
    >
      {children}
    </ChatContext.Provider>
  )
}

/**
 * Returns the shared chat state when rendered under a ChatProvider (the normal
 * in-app case, so the conversation survives tab navigation). Falls back to
 * component-local state when there's no provider, so AdvisorTab still renders
 * standalone (e.g. in tests).
 */
export function useChatState(): ChatState {
  const ctx = useContext(ChatContext)
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState("")
  const [pendingSubmit, setPendingSubmit] = useState(false)
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null)
  const [planHandoff, setPlanHandoff] = useState<string | null>(null)
  return ctx ?? { turns, setTurns, input, setInput, pendingSubmit, setPendingSubmit, activeConversationId, setActiveConversationId, planHandoff, setPlanHandoff }
}
