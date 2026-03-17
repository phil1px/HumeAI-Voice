import type { VisemeFrame, VisemeKey } from "./types";
import { DIGRAPH_RULES, SINGLE_CHAR_RULES } from "./rules";
import {
  getVisemeDuration,
  WORD_GAP_MS,
  COMMA_PAUSE_MS,
  SENTENCE_PAUSE_MS,
} from "./timing";
import type { Tone } from "@/lib/schemas/response";

/**
 * Convert reply text into a timed viseme frame sequence.
 * Uses a rule-based grapheme-to-viseme approach for plausible lip sync.
 */
export function textToVisemeTrack(
  text: string,
  tone?: Tone
): VisemeFrame[] {
  const frames: VisemeFrame[] = [];
  const normalized = text.toLowerCase();

  let i = 0;
  while (i < normalized.length) {
    const char = normalized[i];

    // Handle whitespace (word gaps)
    if (char === " " || char === "\n" || char === "\t") {
      addOrExtendNeutral(frames, WORD_GAP_MS);
      i++;
      continue;
    }

    // Handle punctuation pauses
    if (char === "." || char === "!" || char === "?") {
      addOrExtendNeutral(frames, SENTENCE_PAUSE_MS);
      i++;
      continue;
    }

    if (char === "," || char === ";" || char === ":") {
      addOrExtendNeutral(frames, COMMA_PAUSE_MS);
      i++;
      continue;
    }

    // Skip other non-alpha characters
    if (!/[a-z]/.test(char)) {
      i++;
      continue;
    }

    // Try digraph rules first (longest match)
    let matched = false;
    if (i + 1 < normalized.length) {
      const digraph = normalized.slice(i, i + 2);
      for (const [pattern, viseme] of DIGRAPH_RULES) {
        if (digraph === pattern) {
          frames.push({ key: viseme, duration_ms: getVisemeDuration(viseme) });
          i += 2;
          matched = true;
          break;
        }
      }
    }

    if (!matched) {
      // Single character rule
      const viseme = SINGLE_CHAR_RULES[char];
      if (viseme) {
        frames.push({ key: viseme, duration_ms: getVisemeDuration(viseme) });
      }
      i++;
    }
  }

  // Apply tone-based emotional overlays
  if (tone) {
    applyToneOverlay(frames, tone);
  }

  return frames;
}

/**
 * Add a NEUTRAL pause frame, or extend the last one if it's already NEUTRAL.
 */
function addOrExtendNeutral(frames: VisemeFrame[], duration: number): void {
  const last = frames[frames.length - 1];
  if (last && last.key === "NEUTRAL") {
    last.duration_ms += duration;
  } else {
    frames.push({ key: "NEUTRAL", duration_ms: duration });
  }
}

/**
 * Insert periodic expression frames based on the response tone.
 * For example, "amused" inserts SMILE frames every ~2 seconds.
 */
function applyToneOverlay(frames: VisemeFrame[], tone: Tone): void {
  const config = TONE_OVERLAY_CONFIG[tone];
  if (!config) return;

  let elapsed = 0;
  let nextInsert = config.intervalMs;

  // Work on a copy of indices to avoid mutation issues
  const insertions: { index: number; frame: VisemeFrame }[] = [];

  for (let i = 0; i < frames.length; i++) {
    elapsed += frames[i].duration_ms;
    if (elapsed >= nextInsert) {
      insertions.push({
        index: i + 1,
        frame: { key: config.viseme, duration_ms: config.durationMs },
      });
      nextInsert = elapsed + config.intervalMs;
    }
  }

  // Insert in reverse order to preserve indices
  for (let j = insertions.length - 1; j >= 0; j--) {
    frames.splice(insertions[j].index, 0, insertions[j].frame);
  }
}

const TONE_OVERLAY_CONFIG: Partial<
  Record<Tone, { viseme: VisemeKey; intervalMs: number; durationMs: number }>
> = {
  amused: { viseme: "SMILE", intervalMs: 2000, durationMs: 120 },
  enthusiastic: { viseme: "SMILE", intervalMs: 3000, durationMs: 100 },
};
