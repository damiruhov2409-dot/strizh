// The sizes of the street grid and two kinds of dice. Everything that draws a town needs them, and nothing here needs anybody else.
export const BW = 82, BD = 62, AVE = 22, ST = 16, SX = BW + AVE, SZ = BD + ST, NX = 10, NZ = 14, WALK = 5;
// the other shore: small blocks, the beach in the south
export const EX0 = 1660, EX1 = 2775, EZ0 = -963, EZ1 = 600, PX = 112, PZ = 66, HW = 49, HD = 27, COLS = 9, J0 = -15, J1 = 7, MID = 39, BEACH = -1047;
export const colX = i => 1756 + PX * i, rowZ = j => j >= 0 ? 78 + PZ * j : PZ * (j + 1), aveX = i => 1700 + PX * i;
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash = (a, b, c = 0, d = 0) => { let h = Math.imul(a + 1013, 374761393) ^ Math.imul(b + 2027, 668265263) ^ Math.imul(c + 307, 1274126177) ^ Math.imul(d + 53, 2147483647); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
