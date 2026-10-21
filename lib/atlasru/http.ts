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

export function atlasErrorResponse(error: unknown): NextResponse {
  if (error instanceof AtlasRuConfigurationError) {
    const responseBody = { error: error.message };
    const responseOptions = { status: 503 };

    return NextResponse.json(responseBody, responseOptions);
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

    const responseHeaders: Record<string, string> = {};
    if (error.retryAfter !== null) {
      responseHeaders["Retry-After"] = error.retryAfter;
    }

    const responseBody = { error: publicMessage };
    const responseOptions = {
      status: publicStatus,
      headers: responseHeaders,
    };

    return NextResponse.json(responseBody, responseOptions);
  }

  console.error("Unexpected AtlasRU integration failure", error);

  const responseBody = { error: "AtlasRU is temporarily unavailable." };
  const responseOptions = { status: 502 };

  return NextResponse.json(responseBody, responseOptions);
}
