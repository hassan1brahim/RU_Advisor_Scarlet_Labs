import { NextResponse } from "next/server";

import { findAtlasDegreesForCourse } from "@/lib/atlasru/client";
import { atlasErrorResponse } from "@/lib/atlasru/http";

const COURSE_CODE = /^(?:\d{2}:)?\d{3}:\d{3}$/;

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const rawCode = requestUrl.searchParams.get("code");

  let code = "";
  if (rawCode !== null) {
    code = rawCode.trim();
  }

  const codeIsValid = COURSE_CODE.test(code);
  if (codeIsValid === false) {
    const responseBody = {
      error: "code must look like 198:111 or 01:198:111.",
    };
    return NextResponse.json(responseBody, { status: 400 });
  }

  try {
    const atlasResponse = await findAtlasDegreesForCourse(code);
    const response = NextResponse.json(atlasResponse);

    return response;
  } catch (error) {
    const response = atlasErrorResponse(error);
    return response;
  }
}
