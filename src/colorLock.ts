/**
 * Color Lock logic
 *
 * Board notation: a string of 8 digits
 *   digits 0-3  outer ring, slots 1..4 (starting top-right, clockwise)
 *   digits 4-7  inner ring, slots 1..4 (same order)
 *   digit value 0 = empty, 1 = red, 2 = blue, 3 = yellow, 4 = green
 * This is the SWF's outer[] / inner[] array order, index for index.
 */

export const RING_SIZE = 4;

/** 0 = empty, 1 = red, 2 = blue, 3 = yellow, 4 = green */
export type Tile = 0 | 1 | 2 | 3 | 4;
export type Ring = readonly Tile[];
export type Board = Readonly<{ outer: Ring; inner: Ring }>;

export const SOLVED_BOARD: Board = { outer: [1, 2, 3, 4], inner: [1, 2, 3, 0] };

/** How many of each tile exist, indexed by tile: one empty, two each of red/blue/yellow, one green */
const TILE_COUNTS: readonly number[] = [1, 2, 2, 2, 1];

/**
 * SWF generates random permutation of these onto each ring: the empty slot
 * starts on the outer ring and the red tile on the inner ring
 */
const OUTER_DEAL: readonly Tile[] = [0, 1, 2, 3];
const INNER_DEAL: readonly Tile[] = [1, 2, 3, 4];

/** Returns a number in [0, 1) */
export type Random = () => number;

// ---------- validation ----------

/** true for any arrangement of the game's eight tiles */
export const isValidBoard = ({ outer, inner }: Board): boolean => {
  if (outer.length !== RING_SIZE || inner.length !== RING_SIZE) return false;
  const counts = [0, 0, 0, 0, 0];
  for (const cell of [...outer, ...inner]) {
    if (!Number.isInteger(cell) || cell < 0 || cell > 4) return false;
    counts[cell] = (counts[cell] ?? 0) + 1;
  }
  return TILE_COUNTS.every((n, tile) => counts[tile] === n);
};

const isPermutationOf = (cells: Ring, values: readonly Tile[]): boolean =>
  cells.length === values.length && values.every((v) => cells.filter((c) => c === v).length === 1);

/** true only for positions the game can start from (see OUTER_DEAL / INNER_DEAL) */
export const isStartingBoard = ({ outer, inner }: Board): boolean =>
  isPermutationOf(outer, OUTER_DEAL) && isPermutationOf(inner, INNER_DEAL);

// ---------- generation ----------

const swap = <T>(items: T[], i: number, j: number): void => {
  const tmp = items[i] as T;
  items[i] = items[j] as T;
  items[j] = tmp;
};

// Fisher-Yates: every permutation is equally likely, provided `random` is uniform
const shuffled = <T>(items: readonly T[], random: Random): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    swap(result, i, Math.floor(random() * (i + 1))); // j in 0..i, inclusive
  }
  return result;
};

/**
 * Generates a starting position. All 24 * 24 = 576 positions the game can deal are
 * equally likely, because the two rings are shuffled independently and uniformly
 */
export const generateBoard = (random: Random = Math.random): Board => ({
  outer: shuffled(OUTER_DEAL, random),
  inner: shuffled(INNER_DEAL, random),
});

// ---------- notation ----------

export const encodeBoard = ({ outer, inner }: Board): string => [...outer, ...inner].join("");

/** Parses the 8-digit notation
 * returns null unless it is an arrangement of the game's tiles */
export const decodeBoard = (config: string): Board | null => {
  if (!/^[0-4]{8}$/.test(config)) return null;
  const cells = [...config].map(Number) as Tile[];
  const board: Board = { outer: cells.slice(0, RING_SIZE), inner: cells.slice(RING_SIZE) };
  return isValidBoard(board) ? board : null;
};