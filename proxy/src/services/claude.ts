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

const MODEL = "claude-haiku-4-5-20251001";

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
        model: MODEL,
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
 * Stream a Claude response, calling onDelta for each reply_text character as it arrives.
 * Returns the full raw response text when the stream completes.
 *
 * Uses a state machine to extract reply_text from the streaming JSON:
 *   searching → looks for the `"reply_text":"` marker
 *   in_reply  → emits characters until an unescaped closing quote
 *   done      → just accumulates remaining text
 */
export async function callClaudeStream(
  systemPrompt: string,
  messages: ClaudeMessage[],
  onDelta: (text: string) => void
): Promise<string> {
  const stream = getClient().messages.stream({
    model: MODEL,
    max_tokens: 1024,
    system: systemPrompt,
    messages,
  });

  let fullText = "";

  const MARKER = '"reply_text":"';
  let state: "searching" | "in_reply" | "done" = "searching";
  // Sliding window used to detect the marker without missing cross-chunk boundaries
  let markerBuf = "";
  let escaped = false;

  for await (const chunk of stream) {
    if (
      chunk.type === "content_block_delta" &&
      chunk.delta.type === "text_delta"
    ) {
      const text = chunk.delta.text;
      fullText += text;

      for (const ch of text) {
        if (state === "searching") {
          markerBuf += ch;
          // Keep only the last MARKER.length chars to avoid unbounded growth
          if (markerBuf.length > MARKER.length) {
            markerBuf = markerBuf.slice(markerBuf.length - MARKER.length);
          }
          if (markerBuf === MARKER) {
            state = "in_reply";
            markerBuf = "";
          }
        } else if (state === "in_reply") {
          if (escaped) {
            // Decode common JSON escape sequences for readable display
            switch (ch) {
              case '"':  onDelta('"');  break;
              case "\\": onDelta("\\"); break;
              case "n":  onDelta("\n"); break;
              case "r":  onDelta("\r"); break;
              case "t":  onDelta("\t"); break;
              default:   onDelta(ch);
            }
            escaped = false;
          } else if (ch === "\\") {
            escaped = true;
          } else if (ch === '"') {
            state = "done";
          } else {
            onDelta(ch);
          }
        }
        // state === "done": just accumulate fullText, no more deltas
      }
    }
  }

  return fullText;
}

/**
 * Parse Claude's JSON response, stripping markdown code fences and any
 * preamble/postamble text that Claude occasionally adds before or after the JSON object.
 */
export function parseClaudeJson(responseText: string): Record<string, unknown> {
  const cleaned = responseText
    .replace(/^```(?:json)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .trim();

  // Try direct parse first (happy path)
  try {
    return JSON.parse(cleaned);
  } catch {
    // Fall back: extract the first {...} block in case Claude added preamble text
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("No valid JSON object found in Claude response");
  }
}
