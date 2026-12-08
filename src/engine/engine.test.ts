import { describe, expect, it } from "vitest";
import {
  drawNextNumber,
  generateRoomCode,
  secureRandomInt,
  secureShuffle,
} from "./cryptoRandom";
import {
  COLUMN_RANGES,
  dealTickets,
  generateFullSheet,
  type TicketGrid,
} from "./ticketGenerator";
import { ALL_DIVIDEND_IDS, verifyDividend } from "./dividendVerifier";
import { AudioManager, type GameAudioEvent } from "./audioManager";

function extractTicketNumbers(ticket: TicketGrid): number[] {
  const nums: number[] = [];
  for (const row of ticket) {
    for (const cell of row) {
      if (cell !== null) nums.push(cell);
    }
  }
  return nums;
}

describe("cryptoRandom", () => {
  it("passes 100,000-draw Chi-Square uniformity test on secureRandomInt(1, 90)", () => {
    const draws = 100_000;
    const bins = 90;
    const counts = new Array<number>(bins).fill(0);

    for (let i = 0; i < draws; i++) {
      const value = secureRandomInt(1, 90);
      if (value < 1 || value > 90) {
        throw new Error(`Out of range sample: ${value}`);
      }
      counts[value - 1] = (counts[value - 1] ?? 0) + 1;
    }

    const expected = draws / bins;
    let chiSquare = 0;
    for (let i = 0; i < bins; i++) {
      const observed = counts[i]!;
      expect(observed).toBeGreaterThan(0);
      const diff = observed - expected;
      chiSquare += (diff * diff) / expected;
    }

    // df = 89: critical value at p = 0.0001 is ~145.6 (mean expected is 89).
    expect(chiSquare).toBeLessThan(145.6);
  });

  it("shuffles arrays without mutating input and draws all 90 unique numbers", () => {
    const base = Array.from({ length: 90 }, (_, i) => i + 1);
    const shuffled = secureShuffle(base);
    expect(shuffled).toHaveLength(90);
    expect(base[0]).toBe(1);
    expect(new Set(shuffled).size).toBe(90);

    let pool = [...base];
    const drawn: number[] = [];
    while (pool.length > 0) {
      const step = drawNextNumber(pool);
      drawn.push(step.number);
      pool = step.remaining;
    }
    expect(drawn).toHaveLength(90);
    expect(new Set(drawn).size).toBe(90);
  });

  it("generates valid 6-digit room codes", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[1-9][0-9]{5}$/);
    }
  });
});

describe("ticketGenerator", () => {
  it("generates 10,000 Full Sheets (60,000 tickets) with 100% mathematical validity", () => {
    const sheetCount = 10_000;
    const firstSignatures = new Set<string>();
    let verifiedTickets = 0;

    for (let s = 0; s < sheetCount; s++) {
      const sheet = generateFullSheet();
      if (sheet.length !== 6) {
        throw new Error(`Sheet ${s} has ${sheet.length} tickets instead of 6`);
      }

      const sheetNumbers = new Set<number>();

      for (const ticket of sheet) {
        if (ticket.length !== 3) {
          throw new Error(`Ticket has ${ticket.length} rows instead of 3`);
        }
        let ticketNumberCount = 0;

        for (let r = 0; r < 3; r++) {
          const row = ticket[r]!;
          if (row.length !== 9) {
            throw new Error(`Row ${r} has ${row.length} columns instead of 9`);
          }
          let rowCount = 0;
          for (let c = 0; c < 9; c++) {
            if (row[c] !== null) rowCount++;
          }
          if (rowCount !== 5) {
            throw new Error(`Row ${r} has ${rowCount} numbers instead of 5`);
          }
          ticketNumberCount += rowCount;
        }
        if (ticketNumberCount !== 15) {
          throw new Error(`Ticket has ${ticketNumberCount} numbers instead of 15`);
        }

        for (let c = 0; c < 9; c++) {
          const [lo, hi] = COLUMN_RANGES[c]!;
          const colNums: number[] = [];
          for (let r = 0; r < 3; r++) {
            const val = ticket[r]![c]!;
            if (val !== null) {
              if (val < lo || val > hi) {
                throw new Error(`Col ${c} value ${val} outside [${lo}, ${hi}]`);
              }
              if (sheetNumbers.has(val)) {
                throw new Error(`Duplicate number ${val} in sheet ${s}`);
              }
              sheetNumbers.add(val);
              colNums.push(val);
            }
          }
          if (colNums.length < 1 || colNums.length > 3) {
            throw new Error(`Col ${c} has ${colNums.length} numbers`);
          }
          for (let k = 1; k < colNums.length; k++) {
            if (colNums[k]! <= colNums[k - 1]!) {
              throw new Error(`Col ${c} not strictly ascending: ${colNums.join(",")}`);
            }
          }
        }
        verifiedTickets++;
      }

      if (sheetNumbers.size !== 90) {
        throw new Error(`Sheet ${s} covered ${sheetNumbers.size} numbers instead of 90`);
      }
      if (s < 50) {
        firstSignatures.add(JSON.stringify(sheet[0]));
      }
    }

    expect(verifiedTickets).toBe(60_000);
    expect(firstSignatures.size).toBe(50);
  }, 30_000);

  it("deals 1..6 non-overlapping tickets and rejects invalid counts", () => {
    for (let count = 1; count <= 6; count++) {
      const dealt = dealTickets(count);
      expect(dealt).toHaveLength(count);
      const allNums = dealt.flatMap(extractTicketNumbers);
      expect(allNums).toHaveLength(count * 15);
      expect(new Set(allNums).size).toBe(count * 15);
    }

    expect(() => dealTickets(0)).toThrow();
    expect(() => dealTickets(7)).toThrow();
    expect(() => dealTickets(2.5)).toThrow();
  });
});

describe("dividendVerifier", () => {
  // Deterministic test fixture representing a valid 3x9 Indian Housie ticket
  const sampleTicket: TicketGrid = [
    [1, 12, null, 31, null, 52, null, 71, null],
    [null, 15, 24, null, 44, null, 63, null, 85],
    [3, null, 28, 39, null, 57, null, 79, null],
  ];

  const allSampleNums = extractTicketNumbers(sampleTicket);
  const nonTicketNums = Array.from({ length: 90 }, (_, i) => i + 1).filter(
    (n) => !allSampleNums.includes(n),
  );

  it("verifies all 18 Indian dividends for valid wins and false Bogey claims", () => {
    expect(ALL_DIVIDEND_IDS).toHaveLength(18);

    const expectValid = (
      id: (typeof ALL_DIVIDEND_IDS)[number],
      called: number[],
      marked: number[] = called,
      unluckyThreshold?: number,
    ) => {
      const res = verifyDividend(id, sampleTicket, called, {
        markedNumbers: marked,
        ...(unluckyThreshold !== undefined ? { unluckyThreshold } : {}),
      });
      expect(res.isValid).toBe(true);
      expect(res.status).toBe("valid");
    };

    const expectBogey = (
      id: (typeof ALL_DIVIDEND_IDS)[number],
      called: number[],
      marked: number[] = called,
      unluckyThreshold?: number,
    ) => {
      const res = verifyDividend(id, sampleTicket, called, {
        markedNumbers: marked,
        ...(unluckyThreshold !== undefined ? { unluckyThreshold } : {}),
      });
      expect(res.isValid).toBe(false);
      expect(res.status).toBe("bogey");
    };

    // 1. early5
    expectValid("early5", [1, 12, 31, 52, 71]);
    expectBogey("early5", [1, 12, 31, 52], [1, 12, 31, 52, 71]); // accidentally marked uncalled 71 -> bogey

    // 2. early7
    expectValid("early7", [1, 12, 31, 52, 71, 15, 24]);
    expectBogey("early7", [1, 12, 31, 52, 71, 15]);

    // 3. topLine
    expectValid("topLine", [1, 12, 31, 52, 71]);
    expectBogey("topLine", [1, 12, 31, 52], [1, 12, 31, 52, 71]);

    // 4. middleLine
    expectValid("middleLine", [15, 24, 44, 63, 85]);
    expectBogey("middleLine", [15, 24, 44, 63]);

    // 5. bottomLine
    expectValid("bottomLine", [3, 28, 39, 57, 79]);
    expectBogey("bottomLine", [3, 28, 39, 57]);

    // 6. fourCorners (top-left=1, top-right=71, bottom-left=3, bottom-right=79)
    expectValid("fourCorners", [1, 71, 3, 79]);
    expectBogey("fourCorners", [1, 71, 3]);

    // 7. star (4 corners + center of middle row = 44)
    expectValid("star", [1, 71, 3, 79, 44]);
    expectBogey("star", [1, 71, 3, 79]);

    // 8. breakfast (cols 0,1,2 -> 1, 3, 12, 15, 24, 28)
    expectValid("breakfast", [1, 3, 12, 15, 24, 28]);
    expectBogey("breakfast", [1, 3, 12, 15, 24]);

    // 9. lunch (cols 3,4,5 -> 31, 39, 44, 52, 57)
    expectValid("lunch", [31, 39, 44, 52, 57]);
    expectBogey("lunch", [31, 39, 44, 52]);

    // 10. dinner (cols 6,7,8 -> 63, 71, 79, 85)
    expectValid("dinner", [63, 71, 79, 85]);
    expectBogey("dinner", [63, 71, 79]);

    // 11. bamboo (3rd number of each row -> 31, 44, 39)
    expectValid("bamboo", [31, 44, 39]);
    expectBogey("bamboo", [31, 44]);

    // 12. temperature (min=1, max=85)
    expectValid("temperature", [1, 85]);
    expectBogey("temperature", [1]);

    // 13. unlucky (0 matches and 0 marks after >= 15 calls by default, configurable threshold)
    expectValid("unlucky", nonTicketNums.slice(0, 15), []);
    expectBogey("unlucky", nonTicketNums.slice(0, 14), []);
    expectBogey("unlucky", [...nonTicketNums.slice(0, 14), 1], []);
    expectBogey("unlucky", nonTicketNums.slice(0, 15), [1]); // accidental uncalled mark
    expectBogey("unlucky", nonTicketNums.slice(0, 15), [], 20);
    expectValid("unlucky", nonTicketNums.slice(0, 20), [], 20);

    // 14 & 15. halfSheet & fullSheet
    const fullSheet = generateFullSheet();
    const oneHitPerTicket = fullSheet.map((t) => extractTicketNumbers(t)[0]!);

    expect(
      verifyDividend("halfSheet", fullSheet.slice(0, 3), oneHitPerTicket.slice(0, 3), {
        markedNumbers: oneHitPerTicket.slice(0, 3),
      }).status,
    ).toBe("valid");
    expect(
      verifyDividend("halfSheet", fullSheet.slice(0, 3), oneHitPerTicket.slice(0, 2), {
        markedNumbers: oneHitPerTicket.slice(0, 2),
      }).status,
    ).toBe("bogey");
    expect(
      verifyDividend("halfSheet", fullSheet.slice(0, 2), oneHitPerTicket.slice(0, 2), {
        markedNumbers: oneHitPerTicket.slice(0, 2),
      }).status,
    ).toBe("bogey");

    expect(
      verifyDividend("fullSheet", fullSheet, oneHitPerTicket, {
        markedNumbers: oneHitPerTicket,
      }).status,
    ).toBe("valid");
    expect(
      verifyDividend("fullSheet", fullSheet, oneHitPerTicket.slice(0, 5), {
        markedNumbers: oneHitPerTicket.slice(0, 5),
      }).status,
    ).toBe("bogey");
    expect(
      verifyDividend("fullSheet", fullSheet.slice(0, 5), oneHitPerTicket.slice(0, 5), {
        markedNumbers: oneHitPerTicket.slice(0, 5),
      }).status,
    ).toBe("bogey");

    // 16, 17, 18. fullHouse1, fullHouse2, fullHouse3
    for (const fh of ["fullHouse1", "fullHouse2", "fullHouse3"] as const) {
      expectValid(fh, allSampleNums);
      expectBogey(fh, allSampleNums.slice(0, 14));
    }
  });

  it("enforces compulsory manual marking and on-the-current-number claim rules", () => {
    // a) Late mark + claiming after an unrelated next number (25) is called -> late_claim
    const topLineCallsThenUnrelated = [12, 31, 52, 71, 1, 25];
    const lateTopLine = verifyDividend("topLine", sampleTicket, topLineCallsThenUnrelated, {
      markedNumbers: [12, 31, 52, 71, 1],
    });
    expect(lateTopLine.isValid).toBe(false);
    expect(lateTopLine.status).toBe("late_claim");

    const lateEarly5 = verifyDividend("early5", sampleTicket, [1, 12, 31, 52, 71, 25], {
      markedNumbers: [1, 12, 31, 52, 71],
    });
    expect(lateEarly5.isValid).toBe(false);
    expect(lateEarly5.status).toBe("late_claim");

    // b) Late mark on 1, then later 3 is called and marked on time completing a prize -> valid
    const fourCornersLateMarkThen3 = verifyDividend(
      "fourCorners",
      sampleTicket,
      [1, 71, 79, 25, 3],
      { markedNumbers: [1, 71, 79, 3] },
    );
    expect(fourCornersLateMarkThen3.isValid).toBe(true);
    expect(fourCornersLateMarkThen3.status).toBe("valid");

    const early5LateMarkThen3 = verifyDividend(
      "early5",
      sampleTicket,
      [1, 12, 31, 52, 25, 3],
      { markedNumbers: [1, 12, 31, 52, 3] },
    );
    expect(early5LateMarkThen3.isValid).toBe(true);
    expect(early5LateMarkThen3.status).toBe("valid");

    // c) Unmarked ticket -> rejected (unmarked)
    const unmarkedTopLine = verifyDividend("topLine", sampleTicket, [12, 31, 52, 71, 1], {
      markedNumbers: [12, 31, 52, 71], // forgot to mark 1
    });
    expect(unmarkedTopLine.isValid).toBe(false);
    expect(unmarkedTopLine.status).toBe("unmarked");

    const unmarkedEarly5 = verifyDividend("early5", sampleTicket, [1, 12, 31, 52, 71], {
      markedNumbers: [1, 12, 31, 52],
    });
    expect(unmarkedEarly5.isValid).toBe(false);
    expect(unmarkedEarly5.status).toBe("unmarked");

    const sheet = generateFullSheet();
    const hits = sheet.map((t) => extractTicketNumbers(t)[0]!);
    const unmarkedHalfSheet = verifyDividend("halfSheet", sheet.slice(0, 3), hits.slice(0, 3), {
      markedNumbers: hits.slice(0, 2),
    });
    expect(unmarkedHalfSheet.isValid).toBe(false);
    expect(unmarkedHalfSheet.status).toBe("unmarked");

    const lateHalfSheet = verifyDividend(
      "halfSheet",
      sheet.slice(0, 3),
      [...hits.slice(0, 3), ...extractTicketNumbers(sheet[5]!).slice(0, 1)],
      { markedNumbers: hits.slice(0, 3) },
    );
    expect(lateHalfSheet.isValid).toBe(false);
    expect(lateHalfSheet.status).toBe("late_claim");

    // d) Uncalled number marked -> bogey
    const uncalledBogey = verifyDividend("topLine", sampleTicket, [12, 31, 52, 71], {
      markedNumbers: [12, 31, 52, 71, 1],
    });
    expect(uncalledBogey.isValid).toBe(false);
    expect(uncalledBogey.status).toBe("bogey");
  });
});

describe("audioManager", () => {
  it("loads all 90 numbers and 8 game event scripts in en and hi", () => {
    const mgr = new AudioManager();
    const events: GameAudioEvent[] = [
      "start",
      "claim_in",
      "valid_win",
      "bogey",
      "fullhouse",
      "tie_split",
      "pause",
      "gameover",
    ];

    for (const lang of ["en", "hi"] as const) {
      mgr.setLanguage(lang);
      expect(mgr.getLanguage()).toBe(lang);

      for (let n = 1; n <= 90; n++) {
        expect(mgr.getNumberScript(n)).toBeTruthy();
      }
      for (const ev of events) {
        expect(mgr.getEventScript(ev)).toBeTruthy();
      }
    }

    mgr.setMuted(true);
    expect(mgr.isMuted()).toBe(true);
    mgr.setMuted(false);
    expect(mgr.isMuted()).toBe(false);
  });
});
