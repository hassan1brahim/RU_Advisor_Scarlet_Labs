import "server-only";

import type {
  AtlasDegree,
  AtlasDegreeCourseMatch,
  AtlasDegreeSummary,
  AtlasPage,
} from "./types";

const DEFAULT_BASE_URL = "https://api.atlasru.com/api/public/v1";

interface AtlasRuConfiguration {
  apiKey: string;
  baseUrl: string;
}

export class AtlasRuConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AtlasRuConfigurationError";
  }
}

export class AtlasRuApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfter: string | null,
  ) {
    super(message);
    this.name = "AtlasRuApiError";
  }
}

function getAtlasRuConfiguration(): AtlasRuConfiguration {
  const rawApiKey = process.env.ATLASRU_API_KEY;

  if (rawApiKey === undefined) {
    throw new AtlasRuConfigurationError(
      "ATLASRU_API_KEY is missing. Add it to .env.local before calling AtlasRU.",
    );
  }

  const apiKey = rawApiKey.trim();
  if (apiKey.length === 0) {
    throw new AtlasRuConfigurationError(
      "ATLASRU_API_KEY is missing. Add it to .env.local before calling AtlasRU.",
    );
  }

  const rawBaseUrl = process.env.ATLASRU_API_URL;
  let baseUrl = DEFAULT_BASE_URL;

  if (rawBaseUrl !== undefined && rawBaseUrl.trim().length > 0) {
    baseUrl = rawBaseUrl.trim();
  }

  if (baseUrl.endsWith("/")) {
    baseUrl = baseUrl.slice(0, -1);
  }

  const configuration: AtlasRuConfiguration = {
    apiKey,
    baseUrl,
  };

  return configuration;
}

function getAtlasRuErrorMessage(body: unknown, status: number): string {
  if (body !== null && typeof body === "object" && "message" in body) {
    const message = body.message;

    if (typeof message === "string") {
      return message;
    }
  }

  return `AtlasRU returned HTTP ${status}.`;
}

async function atlasRequest<TResponse>(
  path: string,
  queryParameters?: URLSearchParams,
): Promise<TResponse> {
  const configuration = getAtlasRuConfiguration();
  const apiKey = configuration.apiKey;
  const baseUrl = configuration.baseUrl;

  const fullUrl = `${baseUrl}${path}`;
  const url = new URL(fullUrl); // Making it more convenient to manipulate query params

  if (queryParameters !== undefined) {
    const serializedQuery = queryParameters.toString();
    url.search = serializedQuery;
  }

  const requestHeaders = {
    Accept: "application/json",
    "X-API-Key": apiKey,
  };

  const response = await fetch(url, {
    method: "GET",
    headers: requestHeaders,
    // Always ask AtlasRU for current data instead of reusing a Next.js data-cache entry.
    cache: "no-store",
  });

  let responseBody: unknown = null;
  try {
    responseBody = await response.json();
  } catch {
    responseBody = null;
  }

  if (response.ok === false) {
    const errorMessage = getAtlasRuErrorMessage(responseBody, response.status);
    const retryAfterHeader = response.headers.get("retry-after");

    throw new AtlasRuApiError(errorMessage, response.status, retryAfterHeader);
  }
  return responseBody as TResponse;
}

export interface AtlasDegreeSearch {
  query: string;
  limit?: number;
  offset?: number;
}

export function searchAtlasDegrees(
  options: AtlasDegreeSearch,
): Promise<AtlasPage<AtlasDegreeSummary>> {
  const query = options.query;
  const limit = options.limit === undefined ? 25 : options.limit;
  const offset = options.offset === undefined ? 0 : options.offset;

  const queryParameters = new URLSearchParams();
  queryParameters.set("q", query);
  queryParameters.set("limit", String(limit));
  queryParameters.set("offset", String(offset));

  const request = atlasRequest<AtlasPage<AtlasDegreeSummary>>(
    "/degrees",
    queryParameters,
  );

  return request;
}

export function getAtlasDegree(id: number): Promise<AtlasDegree> {
  const path = `/degrees/${id}`;
  const request = atlasRequest<AtlasDegree>(path);

  return request;
}

export function findAtlasDegreesForCourse(
  code: string,
): Promise<AtlasDegreeCourseMatch[]> {
  const queryParameters = new URLSearchParams();
  queryParameters.set("code", code);

  const request = atlasRequest<AtlasDegreeCourseMatch[]>(
    "/degrees/for-course",
    queryParameters,
  );

  return request;
}
