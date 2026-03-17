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

export interface VisemeFrame {
  key: VisemeKey;
  duration_ms: number;
}
