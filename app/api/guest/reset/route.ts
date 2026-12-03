import { NextResponse } from "next/server";

import { GUEST_COOKIE } from "@/lib/engine/guest";

// Drops the guest token so the next planner request starts a fresh, empty guest.
export function POST() {
  const res = NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  res.cookies.delete(GUEST_COOKIE);
  return res;
}
