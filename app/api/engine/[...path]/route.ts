import "server-only";

import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { GUEST_COOKIE, createGuest, engineBase, type GuestSession } from "@/lib/engine/guest";

// The planning engine's signed-in routes, reached with a one-day guest student.
const ALLOWED = [
  /^auth\/(me|profile)$/,
  /^completed-courses(\/.*)?$/,
  /^transfer-credits(\/.*)?$/,
  /^transcript\/parse$/,
  /^degree-plan(\/.*)?$/,
  /^graduation\/.+$/,
  /^courses(\/.*)?$/,
  /^terms$/,
  /^graph\/.+$/,
  /^calendars(\/active)?$/,
  /^advisor\/.+$/,
];

async function forward(req: NextRequest, path: string, token: string, body: ArrayBuffer | null) {
  const headers: Record<string, string> = { cookie: `session=${token}` };
  const type = req.headers.get("content-type");
  if (type) headers["content-type"] = type;
  const accept = req.headers.get("accept");
  if (accept) headers.accept = accept;
  return fetch(`${engineBase()}/${path}${req.nextUrl.search}`, {
    method: req.method,
    headers,
    body: body && body.byteLength ? body : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(120_000),
  });
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.some((re) => re.test(path))) {
    return NextResponse.json({ error: "Not available here." }, { status: 404 });
  }

  const jar = await cookies();
  let token = jar.get(GUEST_COOKIE)?.value;
  let fresh: GuestSession | null = null;
  const body = req.method === "GET" || req.method === "HEAD" ? null : await req.arrayBuffer();

  if (!token) {
    fresh = await createGuest();
    if (!fresh) return NextResponse.json({ error: "Planner is unavailable right now." }, { status: 503 });
    token = fresh.token;
  }
  let upstream = await forward(req, path, token, body);
  // An expired guest (purged after a day) gets replaced once.
  if (upstream.status === 401 && !fresh) {
    fresh = await createGuest();
    if (fresh) upstream = await forward(req, path, fresh.token, body);
  }

  const res = new NextResponse(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    },
  });
  if (fresh) {
    res.cookies.set(GUEST_COOKIE, fresh.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: fresh.expires_at ? new Date(fresh.expires_at) : undefined,
    });
  }
  return res;
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
