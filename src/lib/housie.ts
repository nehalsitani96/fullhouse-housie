import { audioManager, type AudioLang } from "@/engine/audioManager";
import { generateRoomCode } from "@/engine/cryptoRandom";
import type { DividendId } from "@/engine/dividendVerifier";
import { dealTickets, type TicketCell, type TicketGrid } from "@/engine/ticketGenerator";

export type Cell = TicketCell;
export type Ticket = { id: number; rows: TicketGrid };

export type GameMode = "host" | "auto";
export type BogeyRule = "gentle" | "standard" | "strict";
export type TieRule = "split" | "fastest";

export type Dividend = {
  id: DividendId;
  name: string;
  hindi?: string;
  prize: number;
  enabled: boolean;
  winner?: string[];
};

export interface PlayerInfo {
  name: string;
  avatar: string;
  tickets: number;
  host?: boolean;
}

export interface LocalGameConfig {
  roomCode: string;
  mode: GameMode;
  voice: AudioLang;
  speedSeconds: number;
  ticketsPerPlayer: number;
  unluckyThreshold: number;
  bogeyRule: BogeyRule;
  tieRule: TieRule;
  playerName: string;
  playerAvatar: string;
  dividends: Dividend[];
}

export interface LocalGameState {
  config: LocalGameConfig;
  tickets: Ticket[];
  calls: number[];
  remainingPool: number[];
  /** Remaining calls each ticket is locked for under `standard` bogey rule, keyed by ticket id. */
  ticketLocks: Record<number, number>;
  /** Disqualified dividend IDs per ticket id under `strict` bogey rule. */
  strictDisqualifications: Record<number, DividendId[]>;
}

export const AVATARS = ["🦚", "🪔", "🐯", "🌸", "🏏", "👵", "🐘", "🎉", "🍬", "🌟", "🐒", "🎺"];

export const DEFAULT_DIVIDENDS: Dividend[] = [
  { id: "early5", name: "Early 5", hindi: "Jaldi 5", prize: 50, enabled: true },
  { id: "early7", name: "Early 7", hindi: "Jaldi 7", prize: 70, enabled: true },
  { id: "topLine", name: "Top Line", prize: 100, enabled: true },
  { id: "middleLine", name: "Middle Line", prize: 100, enabled: true },
  { id: "bottomLine", name: "Bottom Line", prize: 100, enabled: true },
  { id: "fourCorners", name: "Four Corners", prize: 80, enabled: true },
  { id: "star", name: "Star", prize: 80, enabled: true },
  { id: "breakfast", name: "Breakfast", prize: 60, enabled: false },
  { id: "lunch", name: "Lunch", prize: 60, enabled: false },
  { id: "dinner", name: "Dinner", prize: 60, enabled: false },
  { id: "bamboo", name: "Bamboo", prize: 60, enabled: false },
  { id: "temperature", name: "Temperature", prize: 60, enabled: false },
  { id: "unlucky", name: "Unlucky Ticket", hindi: "Virgin", prize: 40, enabled: true },
  { id: "halfSheet", name: "Half Sheet Bonus", prize: 150, enabled: false },
  { id: "fullSheet", name: "Full Sheet Bonus", prize: 250, enabled: false },
  { id: "fullHouse1", name: "1st Full House", prize: 500, enabled: true },
  { id: "fullHouse2", name: "2nd Full House", prize: 300, enabled: true },
  { id: "fullHouse3", name: "3rd Full House", prize: 150, enabled: false },
];

export function rhyme(n: number, mode: AudioLang): string {
  return audioManager.getNumberScript(n, mode);
}

const CONFIG_STORAGE_KEY = "fullhouse:localConfig:v1";
const STATE_STORAGE_KEY = "fullhouse:localGameState:v1";

export function createDefaultConfig(overrides?: Partial<LocalGameConfig>): LocalGameConfig {
  return {
    roomCode: overrides?.roomCode ?? generateRoomCode(),
    mode: overrides?.mode ?? "auto",
    voice: overrides?.voice ?? "hi",
    speedSeconds: overrides?.speedSeconds ?? 6,
    ticketsPerPlayer: overrides?.ticketsPerPlayer ?? 3,
    unluckyThreshold: overrides?.unluckyThreshold ?? 15,
    bogeyRule: overrides?.bogeyRule ?? "standard",
    tieRule: overrides?.tieRule ?? "split",
    playerName: overrides?.playerName ?? "You",
    playerAvatar: overrides?.playerAvatar ?? "🦚",
    dividends:
      overrides?.dividends?.map((d) => ({ ...d })) ??
      DEFAULT_DIVIDENDS.map((d) => ({ ...d })),
  };
}

export function createInitialGameState(configInput?: LocalGameConfig): LocalGameState {
  const config = configInput ? createDefaultConfig(configInput) : createDefaultConfig();
  const grids = dealTickets(config.ticketsPerPlayer);
  const tickets: Ticket[] = grids.map((rows, index) => ({
    id: 1001 + index,
    rows,
  }));
  const remainingPool = Array.from({ length: 90 }, (_, i) => i + 1);

  return {
    config: {
      ...config,
      dividends: config.dividends.map((d) => {
        const { winner: _ignored, ...rest } = d;
        return rest;
      }),
    },
    tickets,
    calls: [],
    remainingPool,
    ticketLocks: {},
    strictDisqualifications: {},
  };
}

export function loadLocalConfig(): LocalGameConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalGameConfig;
  } catch {
    return null;
  }
}

export function saveLocalConfig(config: LocalGameConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadLocalGameState(): LocalGameState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalGameState;
  } catch {
    return null;
  }
}

export function saveLocalGameState(state: LocalGameState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
