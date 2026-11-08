import { importAllowed } from "@/lib/guard/importSecret";
import { replaceStoredCourses } from "@/lib/soc/repository";
import { fetchSocCourses } from "@/lib/soc/source";
import { parseTerm } from "@/lib/soc/term";

export async function POST(request: Request) {
  if (!importAllowed(request)) {
    return Response.json({ error: "Import is not allowed." }, { status: 403 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json({ error: "Request body must be an object." }, { status: 400 });
  }

  const term = parseTerm(body as Record<string, unknown>);
  if ("error" in term) {
    return Response.json({ error: term.error }, { status: 400 });
  }

  try {
    const courses = await fetchSocCourses(term);
    const imported = await replaceStoredCourses(term, courses);

    return Response.json({ term, imported });
  } catch (error: unknown) {
    console.error("Schedule of Classes import failed", error);
    return Response.json({ error: "Course import failed." }, { status: 502 });
  }
}
