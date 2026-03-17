import type { VisemeKey } from "@/lib/viseme/types";

export interface SpriteFrame {
  col: number;
  row: number;
}

/**
 * Maps each viseme key to its position in a 4x5 sprite sheet grid.
 * Adjust these coordinates to match your actual sprite sheet layout.
 */
export const SPRITE_MAP: Record<VisemeKey, SpriteFrame> = {
  NEUTRAL: { col: 0, row: 0 },
  AEI: { col: 1, row: 0 },
  O: { col: 2, row: 0 },
  U: { col: 3, row: 0 },
  EE: { col: 0, row: 1 },
  BMP: { col: 1, row: 1 },
  CDGKNSTXYZ: { col: 2, row: 1 },
  FV: { col: 3, row: 1 },
  L: { col: 0, row: 2 },
  R: { col: 1, row: 2 },
  TH: { col: 2, row: 2 },
  QW: { col: 3, row: 2 },
  CHSHJ: { col: 0, row: 3 },
  SMILE: { col: 1, row: 3 },
  SAD: { col: 2, row: 3 },
  ANGRY: { col: 3, row: 3 },
  LAUGHING: { col: 0, row: 4 },
};

/** Number of columns in the sprite sheet grid */
export const SHEET_COLS = 4;

/** Number of rows in the sprite sheet grid */
export const SHEET_ROWS = 5;
