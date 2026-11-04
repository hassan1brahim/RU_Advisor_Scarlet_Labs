import { lookupCourses } from "@/lib/tools/lookups";
import { parseTerm } from "@/lib/soc/term";

export async function GET(request: Request) {
  const parameters = new URL(request.url).searchParams;
  const term = parseTerm(Object.fromEntries(parameters));

  if ("error" in term) {
    return Response.json({ error: term.error }, { status: 400 });
  }

  const query = parameters.get("q") ?? "";

  const result = await lookupCourses({ ...term, query });
  if (result.status === "error") {
    return Response.json({ error: result.message }, { status: 500 });
  }

  return Response.json(result);
}
