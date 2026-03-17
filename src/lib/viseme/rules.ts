import type { VisemeKey } from "./types";

/**
 * English grapheme-to-viseme mapping rules.
 * Digraph rules are checked first (longest match wins),
 * then single character rules.
 */

export const DIGRAPH_RULES: [string, VisemeKey][] = [
  ["th", "TH"],
  ["sh", "CHSHJ"],
  ["ch", "CHSHJ"],
  ["zh", "CHSHJ"],
  ["dg", "CHSHJ"],
  ["oo", "U"],
  ["ee", "EE"],
  ["ea", "EE"],
  ["ou", "O"],
  ["ow", "O"],
  ["qu", "QW"],
  ["wh", "QW"],
  ["ph", "FV"],
  ["ck", "CDGKNSTXYZ"],
  ["ng", "CDGKNSTXYZ"],
];

export const SINGLE_CHAR_RULES: Record<string, VisemeKey> = {
  a: "AEI",
  e: "AEI",
  i: "AEI",
  o: "O",
  u: "U",
  b: "BMP",
  m: "BMP",
  p: "BMP",
  f: "FV",
  v: "FV",
  l: "L",
  r: "R",
  w: "QW",
  j: "CHSHJ",
  c: "CDGKNSTXYZ",
  d: "CDGKNSTXYZ",
  g: "CDGKNSTXYZ",
  h: "CDGKNSTXYZ",
  k: "CDGKNSTXYZ",
  n: "CDGKNSTXYZ",
  s: "CDGKNSTXYZ",
  t: "CDGKNSTXYZ",
  x: "CDGKNSTXYZ",
  y: "CDGKNSTXYZ",
  z: "CDGKNSTXYZ",
  q: "QW",
};
