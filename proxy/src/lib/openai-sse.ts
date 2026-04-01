import type { Response } from "express";

/**
 * Stream a text string as OpenAI-compatible SSE chunks.
 * Hume EVI expects this format from the custom LLM endpoint.
 *
 * Format: data: {"id":"...","choices":[{"delta":{"content":"..."}}]}\n\n
 */
export function streamAsOpenAISSE(res: Response, text: string, id: string): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  // Send the text in small chunks to simulate streaming
  const chunkSize = 20; // ~20 chars per chunk for natural pacing
  for (let i = 0; i < text.length; i += chunkSize) {
    const chunk = text.slice(i, i + chunkSize);
    const sseData = JSON.stringify({
      id,
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta: { content: chunk },
          finish_reason: null,
        },
      ],
    });
    res.write(`data: ${sseData}\n\n`);
  }

  // Send the final chunk with finish_reason
  const finalData = JSON.stringify({
    id,
    object: "chat.completion.chunk",
    choices: [
      {
        index: 0,
        delta: {},
        finish_reason: "stop",
      },
    ],
  });
  res.write(`data: ${finalData}\n\n`);
  res.write("data: [DONE]\n\n");
  res.end();
}
