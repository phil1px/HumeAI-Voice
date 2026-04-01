import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  }
  return client;
}

export interface ClaudeMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Call Claude and return the full text response.
 * Retries on transient errors (500, 503, 529).
 */
export async function callClaude(
  systemPrompt: string,
  messages: ClaudeMessage[],
  maxRetries = 3
): Promise<string> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await getClient().messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: systemPrompt,
        messages,
      });

      const block = response.content[0];
      return block.type === "text" ? block.text : "";
    } catch (err: unknown) {
      const status = (err as { status?: number }).status;
      const isRetryable = status === 500 || status === 529 || status === 503;
      if (!isRetryable || attempt === maxRetries) throw err;

      const delay = Math.pow(2, attempt - 1) * 1000;
      console.log(
        `Claude API ${status} — retrying in ${delay}ms (attempt ${attempt}/${maxRetries})`
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("Unreachable");
}

/**
 * Parse Claude's JSON response, stripping markdown code fences if present.
 */
export function parseClaudeJson(responseText: string): Record<string, unknown> {
  const cleaned = responseText
    .replace(/^```(?:json)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .trim();

  return JSON.parse(cleaned);
}
