import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
import { getAnthropic } from "@/lib/anthropic";
import { retrieveContext } from "@/lib/rag/retrieval";
import { buildSystemPrompt } from "@/lib/prompts/system-prompt";
import { textToVisemeTrack } from "@/lib/viseme/mapper";
import { synthesizeSpeech } from "@/lib/voice/synthesize";
import { validateForTts } from "@/lib/voice/security";
import {
  ClaudeResponseSchema,
  type ConversationResponse,
  type AskClintRequest,
} from "@/lib/schemas/response";

/** Simple in-memory rate limiter: IP -> timestamps[] */
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX = 30;

/** Session message counts */
const sessionMessageCounts = new Map<string, number>();
const MAX_SESSION_MESSAGES = 20;

export async function POST(request: NextRequest) {
  try {
    // Rate limit by IP
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please try again later." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as AskClintRequest;
    const { message, session_id, history } = body;

    // Input validation
    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    if (message.length > 500) {
      return NextResponse.json(
        { error: "Message too long. Maximum 500 characters." },
        { status: 400 }
      );
    }

    // Session message limit
    const sessionId = session_id ?? "anonymous";
    const msgCount = sessionMessageCounts.get(sessionId) ?? 0;
    if (msgCount >= MAX_SESSION_MESSAGES) {
      const limitResponse: ConversationResponse = {
        reply_text:
          "We've had a great chat! If you'd like to continue the conversation, feel free to reach out to the real Clint through the contact info on the site.",
        tone: "friendly",
        viseme_track: textToVisemeTrack(
          "We've had a great chat!",
          "friendly"
        ),
        safety_flag: false,
      };
      return NextResponse.json(limitResponse);
    }
    sessionMessageCounts.set(sessionId, msgCount + 1);

    // RAG retrieval
    const retrievedChunks = await retrieveContext(message);
    const contextText = retrievedChunks
      .map(
        (chunk) =>
          `[Source: ${chunk.metadata.source_file ?? "unknown"}, Topic: ${chunk.metadata.heading ?? "general"}]\n${chunk.content}`
      )
      .join("\n\n---\n\n");

    // Build system prompt with context
    const systemPrompt = buildSystemPrompt(contextText);

    // Build conversation messages (include recent history if provided)
    const messages: { role: "user" | "assistant"; content: string }[] = [];
    if (history && Array.isArray(history)) {
      // Take last 6 messages (3 pairs) for context
      const recentHistory = history.slice(-6);
      for (const msg of recentHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({ role: msg.role, content: msg.content });
        }
      }
    }
    messages.push({ role: "user", content: message });

    // Call Claude with retry for transient errors
    const claudeResponse = await callClaudeWithRetry(systemPrompt, messages);

    // Extract text from response
    const responseText =
      claudeResponse.content[0].type === "text"
        ? claudeResponse.content[0].text
        : "";

    // Parse Claude's JSON response (strip markdown code fences if present)
    let parsed;
    try {
      const cleanedText = responseText
        .replace(/^```(?:json)?\s*\n?/i, "")
        .replace(/\n?```\s*$/i, "")
        .trim();
      parsed = ClaudeResponseSchema.parse(JSON.parse(cleanedText));
    } catch {
      // If Claude didn't return valid JSON, wrap the text as a fallback
      console.error("Failed to parse Claude JSON response:", responseText);
      parsed = {
        reply_text: responseText || "I'm having trouble responding right now.",
        tone: "neutral" as const,
        scene: null,
        safety_flag: false,
        safety_reason: null,
      };
    }

    // Generate viseme track from reply text
    const visemeTrack = textToVisemeTrack(parsed.reply_text, parsed.tone);

    // Build the response
    const response: ConversationResponse = {
      reply_text: parsed.reply_text,
      tone: parsed.tone,
      scene: parsed.scene ?? undefined,
      viseme_track: visemeTrack,
      safety_flag: parsed.safety_flag,
      safety_reason: parsed.safety_reason ?? undefined,
      ...(parsed.attachments?.length ? { attachments: parsed.attachments } : {}),
    };

    // TTS synthesis (skip if safety flagged or no voice config)
    if (!parsed.safety_flag && process.env.HUME_VOICE_ID) {
      const ttsCheck = validateForTts(
        parsed.reply_text,
        sessionId,
        parsed.safety_flag
      );

      if (ttsCheck.allowed) {
        const synthesis = await synthesizeSpeech(parsed.reply_text);
        if (synthesis) {
          response.audio = {
            data_base64: synthesis.audioBase64,
            format: "mp3",
            duration_ms: synthesis.durationMs,
            script: parsed.reply_text,
          };
        }
      } else {
        console.log("TTS blocked:", ttsCheck.reason);
      }
    }

    // Audit log
    console.log(
      JSON.stringify({
        type: "ask-clint",
        session_id: sessionId,
        message: message.slice(0, 100),
        reply_length: parsed.reply_text.length,
        tone: parsed.tone,
        scene: parsed.scene ?? null,
        safety_flag: parsed.safety_flag,
        safety_reason: parsed.safety_reason,
        has_audio: !!response.audio,
        timestamp: new Date().toISOString(),
      })
    );

    return NextResponse.json(response);
  } catch (error) {
    console.error("ask-clint error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}

async function callClaudeWithRetry(
  systemPrompt: string,
  messages: { role: "user" | "assistant"; content: string }[],
  maxRetries = 3
) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await getAnthropic().messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: systemPrompt,
        messages,
      });
    } catch (err: unknown) {
      const status = (err as { status?: number }).status;
      const isRetryable = status === 500 || status === 529 || status === 503;
      if (!isRetryable || attempt === maxRetries) throw err;
      const delay = Math.pow(2, attempt - 1) * 1000; // 1s, 2s, 4s
      console.log(`Claude API ${status} — retrying in ${delay}ms (attempt ${attempt}/${maxRetries})`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("Unreachable");
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    return false;
  }

  recent.push(now);
  rateLimitMap.set(ip, recent);
  return true;
}
