import "server-only";

import {
  findAtlasDegreesForCourse,
  getAtlasDegree,
  searchAtlasDegrees,
  type AtlasDegreeSearch,
} from "@/lib/atlasru/client";
import { atlasPublicError } from "@/lib/atlasru/http";
import { searchStoredCourses, type CourseSearch, type StoredCourseSearch } from "@/lib/soc/repository";

// What a tool hands the model. A failed lookup stays an error, so it can't read as "no results".
export interface LookupError {
  status: "error";
  source: "schedule_of_classes" | "atlasru";
  message: string;
}

export async function lookupCourses(options: CourseSearch): Promise<StoredCourseSearch | LookupError> {
  try {
    return await searchStoredCourses(options);
  } catch (error: unknown) {
    console.error("Stored course search failed", error);
    return {
      status: "error",
      source: "schedule_of_classes",
      message: "Course search is temporarily unavailable.",
    };
  }
}

async function atlasLookup<TData>(
  request: () => Promise<TData>,
): Promise<{ status: "ok"; data: TData } | LookupError> {
  try {
    return { status: "ok", data: await request() };
  } catch (error: unknown) {
    return { status: "error", source: "atlasru", message: atlasPublicError(error).message };
  }
}

export function lookupDegrees(options: AtlasDegreeSearch) {
  return atlasLookup(() => searchAtlasDegrees(options));
}

export function lookupDegree(id: number) {
  return atlasLookup(() => getAtlasDegree(id));
}

export function lookupDegreesForCourse(code: string) {
  return atlasLookup(() => findAtlasDegreesForCourse(code));
}
