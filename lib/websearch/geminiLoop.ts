import type { Content, GoogleGenAI, Part } from "@google/genai";
import { handleWebSearchTool, webSearchToolDeclaration } from "./tool";

const MAX_TOOL_ROUNDS = 3;

interface Options {
  ai: GoogleGenAI;
  model: string;
  contents: Content[];
  systemInstruction?: string;
}


//  Lets Gemini call web_search, runs it server-side, feeds the result back,
//  and returns the final answer text.

export async function generateWithWebSearch(opts: Options): Promise<string> {
  const { ai, model, systemInstruction } = opts;
  const contents: Content[] = [...opts.contents];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const allowTools = round < MAX_TOOL_ROUNDS; // last round: force a text answer
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        ...(allowTools && {
          tools: [
            {
              functionDeclarations: [
                {
                  name: webSearchToolDeclaration.name,
                  description: webSearchToolDeclaration.description,
                  parametersJsonSchema: webSearchToolDeclaration.parameters,
                },
              ],
            },
          ],
        }),
      },
    });

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) return response.text ?? "";

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) contents.push(modelContent);

    const parts: Part[] = [];
    for (const call of calls) {
      if (call.name === webSearchToolDeclaration.name) {
        const result = await handleWebSearchTool(call.args ?? {});
        parts.push({
          functionResponse: { id: call.id, name: call.name, response: { output: result } },
        });
      } else {
        parts.push({
          functionResponse: { id: call.id, name: call.name ?? "unknown", response: { error: "Unknown tool." } },
        });
      }
    }
    contents.push({ role: "user", parts });
  }
  return "I couldn't finish that search. Please try again.";
}