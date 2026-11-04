import { NextResponse } from "next/server";
import { webSearch } from "@/lib/websearch/client";

export const runtime = "nodejs";

// GET /api/websearch?q=Data%20Structures%20professor%20advice&source=reddit|rutgers|any
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? "";
  if (!q.trim()) {
    return NextResponse.json({ error: "Missing q parameter." }, { status: 400 });
  }
  const result = await webSearch(q, searchParams.get("source") ?? undefined);
  return NextResponse.json(result);
}