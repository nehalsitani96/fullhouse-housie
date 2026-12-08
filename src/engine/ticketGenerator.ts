import { secureRandomInt, secureShuffle } from "./cryptoRandom";

/** A 3x9 Indian Housie ticket grid where empty cells are `null`. */
export type TicketCell = number | null;
export type TicketGrid = TicketCell[][];

const TICKETS_PER_SHEET = 6;
const ROWS_PER_TICKET = 3;
const COLS_PER_TICKET = 9;
const NUMBERS_PER_ROW = 5;
const NUMBERS_PER_TICKET = 15;

/** Inclusive [min, max] range for each of the 9 Housie columns (1–9, 10–19, ..., 80–90). */
export const COLUMN_RANGES: readonly (readonly [number, number])[] = [
  [1, 9],
  [10, 19],
  [20, 29],
  [30, 39],
  [40, 49],
  [50, 59],
  [60, 69],
  [70, 79],
  [80, 90],
] as const;

const COLUMN_SIZES = COLUMN_RANGES.map(([lo, hi]) => hi - lo + 1); // [9, 10, ..., 10, 11]

/**
 * Builds a freshly randomized 6x9 matrix of column counts where:
 * - Every cell is in `{1, 2, 3}`
 * - Every ticket row sums to `15`
 * - Every column `c` sums to `COLUMN_SIZES[c]` (`9`, `10`, ..., `11`)
 */
function generateColumnCountMatrix(): number[][] {
  // Start with 1 number in every (ticket, col) so every column has >= 1 number.
  const counts: number[][] = Array.from({ length: TICKETS_PER_SHEET }, () =>
    Array.from({ length: COLS_PER_TICKET }, () => 1),
  );
  const ticketRemaining = Array.from({ length: TICKETS_PER_SHEET }, () => NUMBERS_PER_TICKET - COLS_PER_TICKET); // 6 each
  const colExtra = COLUMN_SIZES.map((size) => size - TICKETS_PER_SHEET); // [3, 4, 4, 4, 4, 4, 4, 4, 5]

  // Assign remaining 36 slots across columns in shuffled order, prioritizing
  // tickets with the highest remaining deficit (ties broken uniformly at random).
  const colOrder = secureShuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  for (const col of colOrder) {
    let needed = colExtra[col]!;
    while (needed > 0) {
      let maxDeficit = -1;
      for (let t = 0; t < TICKETS_PER_SHEET; t++) {
        if (counts[t]![col]! < 3 && ticketRemaining[t]! > maxDeficit) {
          maxDeficit = ticketRemaining[t]!;
        }
      }
      const candidates: number[] = [];
      for (let t = 0; t < TICKETS_PER_SHEET; t++) {
        if (counts[t]![col]! < 3 && ticketRemaining[t]! === maxDeficit) {
          candidates.push(t);
        }
      }
      const chosenTicket = candidates[secureRandomInt(0, candidates.length - 1)]!;
      counts[chosenTicket]![col] = counts[chosenTicket]![col]! + 1;
      ticketRemaining[chosenTicket] = ticketRemaining[chosenTicket]! - 1;
      needed--;
    }
  }

  // Mix the count matrix with random 2x2 alternating rectangle swaps so
  // 1s, 2s, and 3s appear across all columns in natural, non-uniform patterns
  // while strictly preserving row sums (=15), column sums, and [1, 3] bounds.
  for (let step = 0; step < 120; step++) {
    const t1 = secureRandomInt(0, TICKETS_PER_SHEET - 1);
    let t2 = secureRandomInt(0, TICKETS_PER_SHEET - 2);
    if (t2 >= t1) t2++;

    const c1 = secureRandomInt(0, COLS_PER_TICKET - 1);
    let c2 = secureRandomInt(0, COLS_PER_TICKET - 2);
    if (c2 >= c1) c2++;

    const a = counts[t1]![c1]!;
    const b = counts[t1]![c2]!;
    const c = counts[t2]![c1]!;
    const d = counts[t2]![c2]!;

    if (a < 3 && d < 3 && b > 1 && c > 1) {
      counts[t1]![c1] = a + 1;
      counts[t1]![c2] = b - 1;
      counts[t2]![c1] = c - 1;
      counts[t2]![c2] = d + 1;
    } else if (a > 1 && d > 1 && b < 3 && c < 3) {
      counts[t1]![c1] = a - 1;
      counts[t1]![c2] = b + 1;
      counts[t2]![c1] = c + 1;
      counts[t2]![c2] = d - 1;
    }
  }

  return counts;
}

/**
 * Assigns each column's sorted numbers into the 3 rows of a single ticket
 * so every row has exactly 5 numbers and 4 nulls, and columns stay sorted
 * ascending top-to-bottom.
 */
function buildTicketGrid(columnNumbers: number[][]): TicketGrid {
  const grid: TicketGrid = Array.from({ length: ROWS_PER_TICKET }, () =>
    Array.from({ length: COLS_PER_TICKET }, () => null),
  );
  const rowRemaining = [NUMBERS_PER_ROW, NUMBERS_PER_ROW, NUMBERS_PER_ROW];
  const colRows: number[][] = Array.from({ length: COLS_PER_TICKET }, () => []);

  // 1. Columns with 3 numbers must occupy all 3 rows.
  for (let c = 0; c < COLS_PER_TICKET; c++) {
    if (columnNumbers[c]!.length === 3) {
      colRows[c] = [0, 1, 2];
      rowRemaining[0]!--;
      rowRemaining[1]!--;
      rowRemaining[2]!--;
    }
  }

  // 2. Columns with 2 numbers pick the two rows with highest remaining capacity
  // (ties broken uniformly at random), guaranteeing max-min <= 1 at all steps.
  const twoCountCols = secureShuffle(
    Array.from({ length: COLS_PER_TICKET }, (_, c) => c).filter(
      (c) => columnNumbers[c]!.length === 2,
    ),
  );
  for (const c of twoCountCols) {
    const order = secureShuffle([0, 1, 2]).sort(
      (r1, r2) => rowRemaining[r2]! - rowRemaining[r1]!,
    );
    const rA = order[0]!;
    const rB = order[1]!;
    colRows[c] = rA < rB ? [rA, rB] : [rB, rA];
    rowRemaining[rA]!--;
    rowRemaining[rB]!--;
  }

  // 3. Columns with 1 number fill the remaining exact row slots in shuffled order.
  const oneCountCols = Array.from({ length: COLS_PER_TICKET }, (_, c) => c).filter(
    (c) => columnNumbers[c]!.length === 1,
  );
  const remainingSlots: number[] = [];
  for (let r = 0; r < ROWS_PER_TICKET; r++) {
    for (let k = 0; k < rowRemaining[r]!; k++) {
      remainingSlots.push(r);
    }
  }
  const shuffledSlots = secureShuffle(remainingSlots);
  oneCountCols.forEach((c, idx) => {
    colRows[c] = [shuffledSlots[idx]!];
  });

  // 4. Place sorted numbers into the assigned rows.
  for (let c = 0; c < COLS_PER_TICKET; c++) {
    const nums = columnNumbers[c]!;
    const rows = colRows[c]!;
    for (let i = 0; i < nums.length; i++) {
      grid[rows[i]!]![c] = nums[i]!;
    }
  }

  return grid;
}

/**
 * Generates a full sheet of 6 mathematically valid 3x9 Indian Housie tickets
 * containing numbers 1..90 exactly once across the sheet.
 */
export function generateFullSheet(): TicketGrid[] {
  const counts = generateColumnCountMatrix();
  const ticketColumns: number[][][] = Array.from({ length: TICKETS_PER_SHEET }, () =>
    Array.from({ length: COLS_PER_TICKET }, () => []),
  );

  for (let c = 0; c < COLS_PER_TICKET; c++) {
    const [lo, hi] = COLUMN_RANGES[c]!;
    const pool: number[] = [];
    for (let n = lo; n <= hi; n++) {
      pool.push(n);
    }
    const shuffledPool = secureShuffle(pool);

    let offset = 0;
    for (let t = 0; t < TICKETS_PER_SHEET; t++) {
      const count = counts[t]![c]!;
      const slice = shuffledPool.slice(offset, offset + count).sort((a, b) => a - b);
      ticketColumns[t]![c] = slice;
      offset += count;
    }
  }

  const tickets = ticketColumns.map((cols) => buildTicketGrid(cols));
  return secureShuffle(tickets);
}

/**
 * Deals `count` (1..6) non-overlapping Indian Housie tickets from a freshly
 * generated and shuffled Full Sheet.
 */
export function dealTickets(count: number): TicketGrid[] {
  if (!Number.isInteger(count) || count < 1 || count > TICKETS_PER_SHEET) {
    throw new RangeError(`Ticket count must be an integer between 1 and 6 (received ${count}).`);
  }
  return generateFullSheet().slice(0, count);
}
