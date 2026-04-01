import type { VisemeKey } from "@/lib/viseme/types";

export interface SpriteFrame {
  col: number;
  row: number;
}

/**
 * Maps each viseme key to its position in the 4x4 sprite sheet grid.
 *
 * Row 0: Neutral, CDGKNSTXYZ, BMP, AEI
 * Row 1: QW, EE, U, CHSHJ
 * Row 2: L, FV, R, TH
 * Row 3: ANGRY, SMILE, SAD, LAUGHING
 */
export const SPRITE_MAP: Record<VisemeKey, SpriteFrame> = {
  NEUTRAL: { col: 0, row: 0 },
  CDGKNSTXYZ: { col: 1, row: 0 },
  BMP: { col: 2, row: 0 },
  AEI: { col: 3, row: 0 },
  QW: { col: 0, row: 1 },
  EE: { col: 1, row: 1 },
  U: { col: 2, row: 1 },
  CHSHJ: { col: 3, row: 1 },
  L: { col: 0, row: 2 },
  FV: { col: 1, row: 2 },
  R: { col: 2, row: 2 },
  TH: { col: 3, row: 2 },
  ANGRY: { col: 0, row: 3 },
  SMILE: { col: 1, row: 3 },
  SAD: { col: 2, row: 3 },
  LAUGHING: { col: 3, row: 3 },
  O: { col: 0, row: 0 }, // fallback to Neutral — add dedicated frame if available
};

/** Number of columns in the sprite sheet grid */
export const SHEET_COLS = 4;

/** Number of rows in the sprite sheet grid */
export const SHEET_ROWS = 4;
