import { NextResponse } from "next/server";

import { searchAtlasDegrees } from "@/lib/atlasru/client";
import {
  atlasErrorResponse,
  nonNegativeInteger,
  positiveInteger,
} from "@/lib/atlasru/http";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const searchParameters = requestUrl.searchParams;

  const rawQuery = searchParameters.get("q");
  let query = "";
  if (rawQuery !== null) {
    query = rawQuery.trim();
  }

  const rawLimit = searchParameters.get("limit");
  const limit = positiveInteger(rawLimit, 25, 100);

  const rawOffset = searchParameters.get("offset");
  const offset = nonNegativeInteger(rawOffset, 0);

  if (query.length < 2) {
    const responseBody = { error: "q must contain at least 2 characters." };
    return NextResponse.json(responseBody, { status: 400 });
  }

  if (limit === null) {
    const responseBody = { error: "limit must be an integer from 1 to 100." };
    return NextResponse.json(responseBody, { status: 400 });
  }

  if (offset === null) {
    const responseBody = { error: "offset must be a non-negative integer." };
    return NextResponse.json(responseBody, { status: 400 });
  }

  try {
    const searchOptions = {
      query: query,
      limit: limit,
      offset: offset,
    };

    const atlasResponse = await searchAtlasDegrees(searchOptions);
    const response = NextResponse.json(atlasResponse);

    return response;
  } catch (error) {
    const response = atlasErrorResponse(error);
    return response;
  }
}
