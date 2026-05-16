import OpenAI from "openai";

const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
const forceLocalAi = process.env.FORCE_LOCAL_AI === "true";

const client = apiKey ? new OpenAI({ apiKey }) : null;

function buildLocalInsights(content) {
  const lines = content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    summary: lines.slice(0, 3).join(" ").slice(0, 240),
    action_items: lines.filter((line) => /^(-|\*|\[\s?\]|todo:)/i.test(line)).slice(0, 5),
    suggested_title: lines[0].slice(0, 60) || "Quick note"
  };
}

export async function generateNoteInsights(content, options = {}) {
  const mode = options.mode === "local" ? "local" : "auto";

  if (!content.trim()) {
    return {
      summary: "",
      action_items: [],
      suggested_title: "Untitled note",
      provider: mode === "local" || forceLocalAi ? "local-fallback" : "openai"
    };
  }

  if (mode === "local" || forceLocalAi || !client) {
    return {
      ...buildLocalInsights(content),
      provider: "local-fallback"
    };
  }

  try {
    const response = await client.responses.create({
      model,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text: "You analyze notes and respond with strict JSON containing summary, action_items, and suggested_title."
            }
          ]
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: `Generate a concise summary, extract action items, and suggest a title for this note:\n\n${content}`
            }
          ]
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "note_analysis",
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              summary: { type: "string" },
              action_items: {
                type: "array",
                items: { type: "string" }
              },
              suggested_title: { type: "string" }
            },
            required: ["summary", "action_items", "suggested_title"]
          }
        }
      }
    });

    return {
      ...JSON.parse(response.output_text),
      provider: "openai"
    };
  } catch (error) {
    if (error?.status === 429) {
      return {
        ...buildLocalInsights(content),
        provider: "local-fallback",
        warning: "Using demo AI mode right now."
      };
    }

    if (error?.name?.includes("OpenAI") || error?.status || error?.code) {
      return {
        ...buildLocalInsights(content),
        provider: "local-fallback",
        warning: "Using demo AI mode right now."
      };
    }

    throw error;
  }
}
