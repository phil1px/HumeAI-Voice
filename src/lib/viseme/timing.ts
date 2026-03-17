import type { VisemeKey } from "./types";

/** Base duration for a consonant phoneme in ms (~150 WPM speaking rate) */
export const BASE_DURATION_MS = 80;

/** Vowel multiplier (vowels are held slightly longer) */
export const VOWEL_MULTIPLIER = 1.2;

/** Pause durations for punctuation */
export const WORD_GAP_MS = 60;
export const COMMA_PAUSE_MS = 200;
export const SENTENCE_PAUSE_MS = 350;

const VOWEL_VISEMES: Set<VisemeKey> = new Set([
  "AEI",
  "O",
  "U",
  "EE",
]);

/** Get the duration for a viseme frame based on its type */
export function getVisemeDuration(key: VisemeKey): number {
  if (VOWEL_VISEMES.has(key)) {
    return Math.round(BASE_DURATION_MS * VOWEL_MULTIPLIER);
  }
  return BASE_DURATION_MS;
}
