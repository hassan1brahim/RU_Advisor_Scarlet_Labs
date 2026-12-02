export const OFFLINE_ERROR_MESSAGE = "You're offline. Reconnect and try again."
/**
 * The device is online but the request never reached the server. Kept apart from
 * OFFLINE_ERROR_MESSAGE so a server problem doesn't send people to check their wifi.
 */
export const UNREACHABLE_ERROR_MESSAGE =
  "Couldn't reach the planner. The server may be down, so try again in a moment."
