import { searchStoredCourses } from "@/lib/soc/repository";
import { parseTerm } from "@/lib/soc/term";

export async function GET(request: Request) {
  const parameters = new URL(request.url).searchParams;
  const term = parseTerm(Object.fromEntries(parameters));

  if ("error" in term) {
    return Response.json({ error: term.error }, { status: 400 });
  }

  const query = parameters.get("q") ?? "";

  try {
    const result = await searchStoredCourses({ ...term, query });
    return Response.json(result);
  } catch (error: unknown) {
    console.error("Stored course search failed", error);
    return Response.json({ error: "Course search is temporarily unavailable." }, { status: 500 });
  }
}
