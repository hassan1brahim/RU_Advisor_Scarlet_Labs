"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { LazyMotion } from "framer-motion"
import { useState, type ReactNode } from "react"
import { shouldRetryQuery } from "@/atlas/lib/api/client"

const loadMotionFeatures = () => import("framer-motion").then((mod) => mod.domMax)

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, retry: shouldRetryQuery, refetchOnWindowFocus: false } },
      }),
  )
  return (
    <QueryClientProvider client={client}>
      <TooltipPrimitive.Provider delayDuration={200}>
        <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>
      </TooltipPrimitive.Provider>
    </QueryClientProvider>
  )
}
