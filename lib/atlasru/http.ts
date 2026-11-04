import { NextResponse } from "next/server";

import { AtlasRuApiError, AtlasRuConfigurationError } from "./client";

export function positiveInteger(
  value: string | null,
  fallback: number,
  maximum?: number,
): number | null {
  if (value === null) {
    return fallback;
  }

  const parsed = Number(value);

  if (Number.isInteger(parsed) === false) {
    return null;
  }

  if (parsed < 1) {
    return null;
  }

  if (maximum !== undefined && parsed > maximum) {
    return null;
  }

  return parsed;
}

export function nonNegativeInteger(value: string | null, fallback: number): number | null {
  if (value === null) {
    return fallback;
  }

  const parsed = Number(value);

  if (Number.isInteger(parsed) === false) {
    return null;
  }

  if (parsed < 0) {
    return null;
  }

  return parsed;
}

interface AtlasPublicError {
  status: number;
  message: string;
  retryAfter: string | null;
}

// Safe to show a client or the model: credential and upstream details stay out.
export function atlasPublicError(error: unknown): AtlasPublicError {
  if (error instanceof AtlasRuConfigurationError) {
    return { status: 503, message: error.message, retryAfter: null };
  }

  if (error instanceof AtlasRuApiError) {
    const safeStatuses = [400, 404, 429];
    const safeUpstreamError = safeStatuses.includes(error.status);

    let publicStatus = 502;
    let publicMessage = "AtlasRU rejected the upstream request.";

    if (safeUpstreamError) {
      publicStatus = error.status;
      publicMessage = error.message;
    }

    return { status: publicStatus, message: publicMessage, retryAfter: error.retryAfter };
  }

  console.error("Unexpected AtlasRU integration failure", error);

  return { status: 502, message: "AtlasRU is temporarily unavailable.", retryAfter: null };
}

export function atlasErrorResponse(error: unknown): NextResponse {
  const { status, message, retryAfter } = atlasPublicError(error);

  const responseHeaders: Record<string, string> = {};
  if (retryAfter !== null) {
    responseHeaders["Retry-After"] = retryAfter;
  }

  return NextResponse.json({ error: message }, { status, headers: responseHeaders });
}
