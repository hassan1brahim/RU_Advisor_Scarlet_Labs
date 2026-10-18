import { NextResponse } from "next/server";

import { getAtlasDegree } from "@/lib/atlasru/client";
import { atlasErrorResponse, positiveInteger } from "@/lib/atlasru/http";

interface DegreeRouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function GET(
  _request: Request,
  context: DegreeRouteContext,
) {
  const routeParameters = await context.params;
  const rawId = routeParameters.id;
  const id = positiveInteger(rawId, 0);

  if (id === null) {
    const responseBody = { error: "id must be a positive integer." };
    return NextResponse.json(responseBody, { status: 400 });
  }

  try {
    const atlasResponse = await getAtlasDegree(id);
    const response = NextResponse.json(atlasResponse);

    return response;
  } catch (error) {
    const response = atlasErrorResponse(error);
    return response;
  }
}
