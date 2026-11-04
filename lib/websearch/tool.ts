import { webSearch } from "./client";
import type { WebSearchResponse } from "./types";

export const webSearchToolDeclaration = {
    name: "web_search",
  description:
    "Search public web pages and Reddit for Rutgers course-advising information that is " +
    "not in the structured Degree Navigator or Schedule of Classes data, such as student " +
    "experiences with a course or professor, workload and difficulty, course sequencing " +
    "tips, and department pages. Results are less authoritative than official Rutgers " +
    "data; Reddit results are student discussion, not policy. Always cite the returned URLs. " +
    "Rutgers has separate New Brunswick, Newark, and Camden programs with different course " +
    "codes and requirements. Include the student's campus in the query (for example " +
    "'Rutgers New Brunswick') and say which campus a result applies to.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "What to search for." },
      source_filter: {
        type: "string",
        enum: ["reddit", "rutgers", "any"],
        description: "Limit to Reddit, rutgers.edu pages, or search anywhere.",
      },
    },
    required: ["query"],
  },
} as const;

export async function handleWebSearchTool(
  args: Record<string, unknown>,
): Promise<WebSearchResponse> {
  const query = typeof args.query === "string" ? args.query : "";
  const filter = typeof args.source_filter === "string" ? args.source_filter : undefined;
  return webSearch(query, filter);
}