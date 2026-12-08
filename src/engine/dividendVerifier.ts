import type { TicketGrid } from "./ticketGenerator";

export type DividendId =
  | "early5"
  | "early7"
  | "topLine"
  | "middleLine"
  | "bottomLine"
  | "fourCorners"
  | "star"
  | "breakfast"
  | "lunch"
  | "dinner"
  | "bamboo"
  | "temperature"
  | "unlucky"
  | "halfSheet"
  | "fullSheet"
  | "fullHouse1"
  | "fullHouse2"
  | "fullHouse3";

export const ALL_DIVIDEND_IDS: readonly DividendId[] = [
  "early5",
  "early7",
  "topLine",
  "middleLine",
  "bottomLine",
  "fourCorners",
  "star",
  "breakfast",
  "lunch",
  "dinner",
  "bamboo",
  "temperature",
  "unlucky",
  "halfSheet",
  "fullSheet",
  "fullHouse1",
  "fullHouse2",
  "fullHouse3",
] as const;

export type ClaimStatus = "valid" | "bogey" | "unmarked" | "late_claim";

export interface VerificationResult {
  isValid: boolean;
  status: ClaimStatus;
  matchedNumbers: number[];
  reason: string;
}

export interface VerifyOptions {
  markedNumbers?: readonly number[] | ReadonlySet<number>;
  unluckyThreshold?: number;
}

const DEFAULT_UNLUCKY_THRESHOLD = 15;

export const UNMARKED_CLAIM_MESSAGE =
  "Manually mark all matching numbers on your ticket before claiming!";
export const LATE_CLAIM_MESSAGE =
  "Missed the call! You must claim on the completing number before the next number is called.";

function toNumberSet(input?: readonly number[] | ReadonlySet<number>): ReadonlySet<number> {
  if (!input) return new Set<number>();
  return input instanceof Set ? input : new Set(input);
}

function rowNumbers(ticket: TicketGrid, rowIndex: number): number[] {
  const row = ticket[rowIndex];
  if (!row) return [];
  return row.filter((cell): cell is number => cell !== null);
}

function allTicketNumbers(ticket: TicketGrid): number[] {
  const nums: number[] = [];
  for (let r = 0; r < ticket.length; r++) {
    const row = ticket[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (cell !== null && cell !== undefined) {
        nums.push(cell);
      }
    }
  }
  return nums;
}

function columnRangeNumbers(ticket: TicketGrid, startCol: number, endColInclusive: number): number[] {
  const nums: number[] = [];
  for (let r = 0; r < ticket.length; r++) {
    const row = ticket[r];
    if (!row) continue;
    for (let c = startCol; c <= endColInclusive; c++) {
      const cell = row[c];
      if (cell !== null && cell !== undefined) {
        nums.push(cell);
      }
    }
  }
  return nums;
}

function getFourCornersNumbers(ticket: TicketGrid): number[] {
  const top = rowNumbers(ticket, 0);
  const bottom = rowNumbers(ticket, 2);
  if (top.length < 2 || bottom.length < 2) return [];
  return [top[0]!, top[top.length - 1]!, bottom[0]!, bottom[bottom.length - 1]!];
}

function getStarNumbers(ticket: TicketGrid): number[] {
  const corners = getFourCornersNumbers(ticket);
  const mid = rowNumbers(ticket, 1);
  if (corners.length !== 4 || mid.length < 3) return [];
  const center = mid[2]!;
  return [...corners, center];
}

function getBambooNumbers(ticket: TicketGrid): number[] {
  const nums: number[] = [];
  for (let r = 0; r < 3; r++) {
    const row = rowNumbers(ticket, r);
    if (row.length < 3) return [];
    nums.push(row[2]!);
  }
  return nums;
}

function getTemperatureNumbers(ticket: TicketGrid): number[] {
  const nums = allTicketNumbers(ticket);
  if (nums.length === 0) return [];
  let min = nums[0]!;
  let max = nums[0]!;
  for (const n of nums) {
    if (n < min) min = n;
    if (n > max) max = n;
  }
  return min === max ? [min] : [min, max];
}

function verifyFixedPattern(
  required: readonly number[],
  calledSet: ReadonlySet<number>,
  markedSet: ReadonlySet<number>,
  currentNumber: number | undefined,
  label: string,
): VerificationResult {
  if (required.length === 0) {
    return {
      isValid: false,
      status: "bogey",
      matchedNumbers: [],
      reason: `Ticket does not have valid numbers for ${label}.`,
    };
  }

  // Check A — Anti-Cheat (Server Truth)
  const calledMatches = required.filter((n) => calledSet.has(n));
  const missingCalled = required.filter((n) => !calledSet.has(n));
  if (missingCalled.length > 0) {
    return {
      isValid: false,
      status: "bogey",
      matchedNumbers: calledMatches,
      reason: `Bogey on ${label}: ${missingCalled.length} of ${required.length} numbers not called yet (${missingCalled.join(", ")}).`,
    };
  }

  // Check B — Compulsory Manual Marking
  const markedMatches = required.filter((n) => markedSet.has(n));
  const missingMarked = required.filter((n) => !markedSet.has(n));
  if (missingMarked.length > 0) {
    return {
      isValid: false,
      status: "unmarked",
      matchedNumbers: markedMatches,
      reason: UNMARKED_CLAIM_MESSAGE,
    };
  }

  // Check C — On-the-Current-Number Rule (No Late Claims)
  if (
    currentNumber === undefined ||
    !required.includes(currentNumber) ||
    !markedSet.has(currentNumber)
  ) {
    return {
      isValid: false,
      status: "late_claim",
      matchedNumbers: markedMatches,
      reason: LATE_CLAIM_MESSAGE,
    };
  }

  return {
    isValid: true,
    status: "valid",
    matchedNumbers: markedMatches,
    reason: `All ${required.length} ${label} numbers called, marked, and claimed on #${currentNumber}.`,
  };
}

function verifyEarlyCount(
  targetCount: 5 | 7,
  label: string,
  ticket: TicketGrid,
  calledSet: ReadonlySet<number>,
  markedSet: ReadonlySet<number>,
  currentNumber: number | undefined,
): VerificationResult {
  const ticketNums = allTicketNumbers(ticket);
  const calledOnTicket = ticketNums.filter((n) => calledSet.has(n));

  // Check A — Anti-Cheat (Server Truth)
  if (calledOnTicket.length < targetCount) {
    return {
      isValid: false,
      status: "bogey",
      matchedNumbers: calledOnTicket,
      reason: `Bogey on ${label}: need ${targetCount} called numbers on ticket, found ${calledOnTicket.length}.`,
    };
  }

  // Check B — Compulsory Manual Marking
  const calledAndMarked = calledOnTicket.filter((n) => markedSet.has(n));
  if (calledAndMarked.length < targetCount) {
    return {
      isValid: false,
      status: "unmarked",
      matchedNumbers: calledAndMarked,
      reason: UNMARKED_CLAIM_MESSAGE,
    };
  }

  // Check C — On-the-Current-Number Rule (No Late Claims)
  if (
    currentNumber === undefined ||
    !ticketNums.includes(currentNumber) ||
    !calledSet.has(currentNumber) ||
    !markedSet.has(currentNumber)
  ) {
    return {
      isValid: false,
      status: "late_claim",
      matchedNumbers: calledAndMarked,
      reason: LATE_CLAIM_MESSAGE,
    };
  }

  return {
    isValid: true,
    status: "valid",
    matchedNumbers: calledAndMarked,
    reason: `${calledAndMarked.length} numbers called and marked on ticket (${label} confirmed on #${currentNumber}).`,
  };
}

function verifySingleTicketDividend(
  dividendId: Exclude<DividendId, "halfSheet" | "fullSheet">,
  ticket: TicketGrid,
  calledSet: ReadonlySet<number>,
  markedSet: ReadonlySet<number>,
  currentNumber: number | undefined,
  unluckyThreshold: number,
): VerificationResult {
  switch (dividendId) {
    case "early5":
      return verifyEarlyCount(5, "Early 5", ticket, calledSet, markedSet, currentNumber);

    case "early7":
      return verifyEarlyCount(7, "Early 7", ticket, calledSet, markedSet, currentNumber);

    case "topLine":
      return verifyFixedPattern(rowNumbers(ticket, 0), calledSet, markedSet, currentNumber, "Top Line");

    case "middleLine":
      return verifyFixedPattern(rowNumbers(ticket, 1), calledSet, markedSet, currentNumber, "Middle Line");

    case "bottomLine":
      return verifyFixedPattern(rowNumbers(ticket, 2), calledSet, markedSet, currentNumber, "Bottom Line");

    case "fourCorners":
      return verifyFixedPattern(getFourCornersNumbers(ticket), calledSet, markedSet, currentNumber, "Four Corners");

    case "star":
      return verifyFixedPattern(getStarNumbers(ticket), calledSet, markedSet, currentNumber, "Star");

    case "breakfast":
      return verifyFixedPattern(columnRangeNumbers(ticket, 0, 2), calledSet, markedSet, currentNumber, "Breakfast (1–29)");

    case "lunch":
      return verifyFixedPattern(columnRangeNumbers(ticket, 3, 5), calledSet, markedSet, currentNumber, "Lunch (30–59)");

    case "dinner":
      return verifyFixedPattern(columnRangeNumbers(ticket, 6, 8), calledSet, markedSet, currentNumber, "Dinner (60–90)");

    case "bamboo":
      return verifyFixedPattern(getBambooNumbers(ticket), calledSet, markedSet, currentNumber, "Bamboo");

    case "temperature":
      return verifyFixedPattern(getTemperatureNumbers(ticket), calledSet, markedSet, currentNumber, "Temperature");

    case "unlucky": {
      const ticketNums = allTicketNumbers(ticket);
      const calledOnTicket = ticketNums.filter((n) => calledSet.has(n));
      const markedOnTicket = ticketNums.filter((n) => markedSet.has(n));

      if (calledSet.size < unluckyThreshold) {
        return {
          isValid: false,
          status: "bogey",
          matchedNumbers: calledOnTicket,
          reason: `Bogey on Unlucky: minimum ${unluckyThreshold} calls required (currently ${calledSet.size}).`,
        };
      }
      if (calledOnTicket.length > 0) {
        return {
          isValid: false,
          status: "bogey",
          matchedNumbers: calledOnTicket,
          reason: `Bogey on Unlucky: ticket already matched ${calledOnTicket.length} called number(s) (${calledOnTicket.join(", ")}).`,
        };
      }
      if (markedOnTicket.length > 0) {
        return {
          isValid: false,
          status: "bogey",
          matchedNumbers: markedOnTicket,
          reason: `Bogey on Unlucky: ticket has uncalled mark(s) (${markedOnTicket.join(", ")}).`,
        };
      }
      return {
        isValid: true,
        status: "valid",
        matchedNumbers: [],
        reason: `0 called and 0 marked after ${calledSet.size} calls — Unlucky Ticket confirmed.`,
      };
    }

    case "fullHouse1":
    case "fullHouse2":
    case "fullHouse3":
      return verifyFixedPattern(allTicketNumbers(ticket), calledSet, markedSet, currentNumber, "Full House");
  }
}

function isTicketGrid(input: TicketGrid | readonly TicketGrid[]): input is TicketGrid {
  if (input.length === 0) return false;
  const firstRow = input[0];
  if (!Array.isArray(firstRow)) return false;
  const firstCell = firstRow[0];
  return !Array.isArray(firstCell);
}

/**
 * Pure server/host-authoritative 3-part Housie dividend verifier:
 * A) Anti-cheat: checks required numbers against `calledNumbers`
 * B) Compulsory manual marking: checks required numbers against `markedNumbers`
 * C) On-the-current-number rule: requires `currentNumber` (`calledNumbers.at(-1)`)
 *    to be part of the claimed winning set and manually marked (except `unlucky`).
 */
export function verifyDividend(
  dividendId: DividendId,
  ticketOrTickets: TicketGrid | readonly TicketGrid[],
  calledNumbers: readonly number[],
  options?: VerifyOptions,
): VerificationResult {
  const calledSet = new Set(calledNumbers);
  const markedSet = toNumberSet(options?.markedNumbers);
  const threshold = options?.unluckyThreshold ?? DEFAULT_UNLUCKY_THRESHOLD;
  const currentNumber =
    calledNumbers.length > 0 ? calledNumbers[calledNumbers.length - 1] : undefined;

  const tickets: readonly TicketGrid[] = isTicketGrid(ticketOrTickets)
    ? [ticketOrTickets]
    : ticketOrTickets;

  if (tickets.length === 0) {
    return {
      isValid: false,
      status: "bogey",
      matchedNumbers: [],
      reason: "No ticket provided for verification.",
    };
  }

  if (dividendId === "halfSheet" || dividendId === "fullSheet") {
    const requiredTickets = dividendId === "halfSheet" ? 3 : 6;
    const label = dividendId === "halfSheet" ? "Half Sheet" : "Full Sheet";

    if (tickets.length < requiredTickets) {
      return {
        isValid: false,
        status: "bogey",
        matchedNumbers: [],
        reason: `Bogey on ${label}: requires ${requiredTickets} tickets, only ${tickets.length} provided.`,
      };
    }

    // Check A — Anti-Cheat (at least 3 or 6 tickets have >= 1 called number)
    const calledHitsPerTicket: number[] = [];
    for (const t of tickets) {
      const hit = allTicketNumbers(t).find((n) => calledSet.has(n));
      if (hit !== undefined) calledHitsPerTicket.push(hit);
    }
    if (calledHitsPerTicket.length < requiredTickets) {
      return {
        isValid: false,
        status: "bogey",
        matchedNumbers: calledHitsPerTicket,
        reason: `Bogey on ${label}: ${calledHitsPerTicket.length} of ${requiredTickets} required tickets have at least 1 called number.`,
      };
    }

    // Check B — Compulsory Manual Marking (at least 3 or 6 tickets have >= 1 called AND marked number)
    const markedQualifyingTickets: TicketGrid[] = [];
    const markedHits: number[] = [];
    for (const t of tickets) {
      const hit = allTicketNumbers(t).find((n) => calledSet.has(n) && markedSet.has(n));
      if (hit !== undefined) {
        markedQualifyingTickets.push(t);
        markedHits.push(hit);
      }
    }
    if (markedQualifyingTickets.length < requiredTickets) {
      return {
        isValid: false,
        status: "unmarked",
        matchedNumbers: markedHits,
        reason: UNMARKED_CLAIM_MESSAGE,
      };
    }

    // Check C — currentNumber MUST be marked on at least one of the tickets in that sheet
    const currentMarkedInSheet =
      currentNumber !== undefined &&
      calledSet.has(currentNumber) &&
      markedSet.has(currentNumber) &&
      tickets.some((t) => allTicketNumbers(t).includes(currentNumber));

    if (!currentMarkedInSheet) {
      return {
        isValid: false,
        status: "late_claim",
        matchedNumbers: markedHits,
        reason: LATE_CLAIM_MESSAGE,
      };
    }

    return {
      isValid: true,
      status: "valid",
      matchedNumbers: markedHits,
      reason: `${markedQualifyingTickets.length} tickets each have a called & marked number (${label} confirmed on #${currentNumber}).`,
    };
  }

  return verifySingleTicketDividend(
    dividendId,
    tickets[0]!,
    calledSet,
    markedSet,
    currentNumber,
    threshold,
  );
}
