import * as z from "zod/v4";

export const VISEME_KEYS = [
  "O",
  "CDGKNSTXYZ",
  "BMP",
  "AEI",
  "QW",
  "EE",
  "U",
  "CHSHJ",
  "L",
  "FV",
  "R",
  "TH",
  "ANGRY",
  "SMILE",
  "SAD",
  "LAUGHING",
  "NEUTRAL",
] as const;

export type VisemeKey = (typeof VISEME_KEYS)[number];

export const ToneSchema = z.enum([
  "neutral",
  "friendly",
  "enthusiastic",
  "thoughtful",
  "amused",
]);

export type Tone = z.infer<typeof ToneSchema>;

/** Schema for Claude's JSON response (before viseme/audio are added server-side) */
export const ClaudeResponseSchema = z.object({
  reply_text: z.string(),
  tone: ToneSchema,
  safety_flag: z.boolean(),
  safety_reason: z.nullable(z.string()),
});

export type ClaudeResponse = z.infer<typeof ClaudeResponseSchema>;

/** A single viseme frame with timing */
export interface VisemeFrame {
  key: VisemeKey;
  duration_ms: number;
}

/** Full API response returned to the frontend */
export interface ConversationResponse {
  reply_text: string;
  tone: Tone;
  viseme_track: VisemeFrame[];
  safety_flag: boolean;
  safety_reason?: string;
  audio?: {
    data_base64: string;
    format: "mp3";
    duration_ms: number;
    script: string;
  };
}

/** Request body for /api/ask-clint */
export interface AskClintRequest {
  message: string;
  session_id?: string;
  history?: { role: "user" | "assistant"; content: string }[];
}
