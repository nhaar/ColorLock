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

// ---------- solving ----------

/** 1-4 = click outer slots 1..4, 5-8 = click inner slots 1..4 */
export type Move = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Find the flat board indices (0-7) adjacent to cell i: other ring same slot, plus both ring neighbours */
const neighbours = (i: number): number[] => {
  const ring = Math.floor(i / RING_SIZE);
  const slot = i % RING_SIZE;
  return [
    (1 - ring) * RING_SIZE + slot,
    ring * RING_SIZE + ((slot + 1) % RING_SIZE),
    ring * RING_SIZE + ((slot + RING_SIZE - 1) % RING_SIZE),
  ];
};

/**
 * Update board after clicking on a tile
 * 
 * Returns the new board, or null if the click does nothing (tile is blocked, or cell is empty) */
export const applyMove = (board: Board, move: Move): Board | null => {
  const cells = [...board.outer, ...board.inner];
  const from = move - 1;
  const tile = cells[from] as Tile;
  if (tile === 0) return null;
  const to = neighbours(from).find((j) => cells[j] === 0);
  if (to === undefined) return null;
  cells[to] = tile;
  cells[from] = 0;
  return {
    outer: cells.slice(0, RING_SIZE) as Tile[],
    inner: cells.slice(RING_SIZE) as Tile[],
  };
};

/**
 * Returns every shortest solution (as lists of moves)
 * - already solved: [[]] (one solution, zero moves)
 * - unsolvable: []
 * returns `null` if board is invalid
 */
export const solveBoard = (board: Board): Move[][] | null => {
  if (!isValidBoard(board)) return null;

  const goal = encodeBoard(SOLVED_BOARD);
  const start = encodeBoard(board);
  if (start === goal) return [[]];

  // for each reached position: every (previous position, move) pair on a shortest route to it
  const parents = new Map<string, { from: string; move: Move }[]>();
  const depth = new Map<string, number>([[start, 0]]);
  let frontier = [start];

  while (frontier.length > 0 && !depth.has(goal)) {
    const next: string[] = [];
    for (const key of frontier) {
      const current = decodeBoard(key) as Board;
      const nextDepth = (depth.get(key) as number) + 1;
      for (let move = 1; move <= 8; move++) {
        const after = applyMove(current, move as Move);
        if (!after) continue;
        const afterKey = encodeBoard(after);
        const seen = depth.get(afterKey);
        if (seen === undefined) {
          depth.set(afterKey, nextDepth);
          parents.set(afterKey, [{ from: key, move: move as Move }]);
          next.push(afterKey);
        } else if (seen === nextDepth) {
          (parents.get(afterKey) as { from: string; move: Move }[]).push({ from: key, move: move as Move });
        }
      }
    }
    frontier = next;
  }

  if (!depth.has(goal)) return [];

  // walk back from the goal through every shortest-path parent
  const solutions: Move[][] = [];
  const walk = (key: string, suffix: Move[]): void => {
    if (key === start) {
      solutions.push(suffix);
      return;
    }
    for (const { from, move } of parents.get(key) as { from: string; move: Move }[]) {
      walk(from, [move, ...suffix]);
    }
  };
  walk(goal, []);
  return solutions;
};