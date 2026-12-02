// Analytics are off in RU Advisor: every posthog call is a no-op.
type Noop = (...args: unknown[]) => undefined
const noop: Noop = () => undefined
const posthog = new Proxy({} as Record<string, Noop>, { get: () => noop })
export default posthog
