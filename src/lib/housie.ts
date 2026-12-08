// Mock data and pure helpers for the FullHouse UI (no backend yet).
export type Cell = number | null;
export type Ticket = { id: number; rows: Cell[][] };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Classic 3x9 ticket: 5 numbers per row, every column used, column c holds c*10..c*10+9 (1-9, 80-90 at the edges). */
export function makeTicket(id: number, seed: number): Ticket {
  const r = rng(seed);
  let layout: boolean[][] = [];
  for (let attempt = 0; attempt < 200; attempt++) {
    layout = [0, 1, 2].map(() => {
      const cols = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => r() - 0.5).slice(0, 5);
      return Array.from({ length: 9 }, (_, c) => cols.includes(c));
    });
    if (Array.from({ length: 9 }, (_, c) => layout.some((row) => row[c])).every(Boolean)) break;
  }
  const rows: Cell[][] = [[], [], []];
  for (let c = 0; c < 9; c++) {
    const lo = c === 0 ? 1 : c * 10;
    const hi = c === 8 ? 90 : c * 10 + 9;
    const need = layout.filter((row) => row[c]).length;
    const pool: number[] = [];
    for (let n = lo; n <= hi; n++) pool.push(n);
    pool.sort(() => r() - 0.5);
    const picks = pool.slice(0, need).sort((a, b) => a - b);
    let k = 0;
    for (let ri = 0; ri < 3; ri++) {
      const row = rows[ri];
      if (!row) continue;
      row.push(layout[ri]?.[c] ? (picks[k++] ?? null) : null);
    }
  }
  return { id, rows };
}

export const RHYMES_EN: Record<number, string> = {
  1: "Kelly's Eye", 2: "One little duck", 3: "Cup of tea", 7: "Lucky seven", 8: "Garden gate",
  9: "Doctor's orders", 10: "Uncle Ben's den", 11: "Legs eleven", 13: "Unlucky for some", 16: "Sweet sixteen",
  21: "Key of the door", 22: "Two little ducks", 26: "Half a crown", 33: "All the threes", 44: "Droopy drawers",
  45: "Halfway there", 47: "Four and seven", 50: "Half a century", 55: "Snakes alive", 66: "Clickety click",
  69: "Either way up", 77: "Sunset strip", 88: "Two fat ladies", 90: "Top of the shop",
};
export const RHYMES_HI: Record<number, string> = {
  1: "Ek ka dum, kaam hai kam", 7: "Saat saheliyan khadi khadi", 9: "Doctor ka order, nau baje", 11: "Do patle pair, gyaarah",
  16: "Solah baras ki umar, sweet sixteen", 20: "Bees saal ki jawani", 22: "Do bataakh, baaees", 33: "Tetees, all the threes bhai",
  42: "Bayaalees, Quit India", 44: "Chawalees, chaar chaar", 47: "Saintaalees, Azaadi wala saal!", 50: "Pachaas, aadha century",
  55: "Pachpan, saanp hi saanp", 66: "Chhiyaasath, clickety click", 77: "Sattattar, do kulhadiyaan", 88: "Atthaasi, do moti aunty",
  90: "Nabbe, top ka number!",
};
export function rhyme(n: number, mode: "en" | "hi") {
  const r = mode === "en" ? RHYMES_EN[n] : RHYMES_HI[n];
  if (r) return r;
  const [a, b] = String(n).split("");
  return mode === "en" ? (b ? `${a} and ${b}, ${n}` : `Number ${n}`) : `Number ${n}, aa gaya!`;
}

export type Dividend = {
  id: string;
  name: string;
  hindi?: string;
  prize: number;
  enabled: boolean;
  winner?: string[];
};

export const DIVIDENDS: Dividend[] = [
  { id: "e5", name: "Early 5", hindi: "Jaldi 5", prize: 50, enabled: true, winner: ["Priya"] },
  { id: "e7", name: "Early 7", hindi: "Jaldi 7", prize: 70, enabled: true },
  { id: "top", name: "Top Line", prize: 100, enabled: true, winner: ["Rohan", "Anjali"] },
  { id: "mid", name: "Middle Line", prize: 100, enabled: true },
  { id: "bot", name: "Bottom Line", prize: 100, enabled: true },
  { id: "corners", name: "Four Corners", prize: 80, enabled: true },
  { id: "star", name: "Star", prize: 80, enabled: true },
  { id: "breakfast", name: "Breakfast", prize: 60, enabled: false },
  { id: "lunch", name: "Lunch", prize: 60, enabled: false },
  { id: "dinner", name: "Dinner", prize: 60, enabled: false },
  { id: "bamboo", name: "Bamboo", prize: 60, enabled: false },
  { id: "temp", name: "Temperature", prize: 60, enabled: false },
  { id: "unlucky", name: "Unlucky Ticket", hindi: "Virgin", prize: 40, enabled: true },
  { id: "half", name: "Half Sheet Bonus", prize: 150, enabled: false },
  { id: "full", name: "Full Sheet Bonus", prize: 250, enabled: false },
  { id: "fh1", name: "1st Full House", prize: 500, enabled: true },
  { id: "fh2", name: "2nd Full House", prize: 300, enabled: true },
  { id: "fh3", name: "3rd Full House", prize: 150, enabled: false },
];

export const PLAYERS = [
  { name: "Nehal", avatar: "🦚", tickets: 2, host: true },
  { name: "Priya", avatar: "🪔", tickets: 3 },
  { name: "Rohan", avatar: "🐯", tickets: 1 },
  { name: "Anjali", avatar: "🌸", tickets: 6 },
  { name: "Vikram", avatar: "🏏", tickets: 2 },
  { name: "Dadi Ji", avatar: "👵", tickets: 4 },
];

export const AVATARS = ["🦚", "🪔", "🐯", "🌸", "🏏", "👵", "🐘", "🎉", "🍬", "🌟", "🐒", "🎺"];

export const ROOM_CODE = "472918";

export const CALLED_SEED = [12, 33, 7, 58, 81, 24, 66, 3, 45, 19, 72, 88, 50, 29, 61, 9, 40, 77, 15, 47];
