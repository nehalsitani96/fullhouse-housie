import {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  serverTimestamp,
  set,
  update,
  type Unsubscribe,
} from "firebase/database";
import { type AudioLang, type GameAudioEvent } from "@/engine/audioManager";
import { drawNextNumber, generateRoomCode } from "@/engine/cryptoRandom";
import {
  ALL_DIVIDEND_IDS,
  verifyDividend,
  type DividendId,
} from "@/engine/dividendVerifier";
import { generateFullSheet, type TicketGrid } from "@/engine/ticketGenerator";
import { ensureSignedIn, getFirebaseDb } from "@/lib/firebase";
import { DEFAULT_DIVIDENDS, type BogeyRule, type Dividend, type Ticket } from "@/lib/housie";

export type RoomMode = "host_led" | "auto_caller";
export type RoomTieRule = "split_same_number" | "fastest_finger";
export type RoomStatus = "lobby" | "playing" | "paused" | "finished";

export interface RoomDividendConfig {
  id: DividendId;
  name: string;
  hindi?: string;
  prize: number;
  enabled: boolean;
}

export interface RoomMeta {
  roomCode: string;
  hostId: string;
  mode: RoomMode;
  voiceMode: AudioLang;
  callIntervalSec: number;
  maxTicketsPerPlayer: number;
  bogeyRule: BogeyRule;
  tieRule: RoomTieRule;
  unluckyThresholdCalls: number;
  status: RoomStatus;
  activeDividends: Record<string, RoomDividendConfig>;
  createdAt?: number;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatar: string;
  ticketCount: number;
  online: boolean;
  isHost: boolean;
  joinedAt?: number;
  lockedUntilCallCount?: number;
  disqualifiedDividends?: Record<string, boolean>;
}

export interface DividendWinnerEntry {
  playerId: string;
  name: string;
  avatar: string;
  amount: number;
  claimedOnNumber: number;
  timestamp: number;
}

export interface RoomDividendWinnerRecord {
  winners: DividendWinnerEntry[];
  claimedOnNumber: number;
  finalizedAt: number;
}

export interface RoomBroadcastEvent {
  id: string;
  type: GameAudioEvent;
  title: string;
  subtitle: string;
  playerName?: string;
  prizeName?: string;
  amount?: number;
  winners?: string[];
  reason?: string;
  penaltyText?: string;
  createdAt: number;
}

export interface RoomGameState {
  calledNumbers: number[];
  currentNumber: number | null;
  paused: boolean;
  pauseUntilMs: number;
  lastEvent: RoomBroadcastEvent | null;
  dividendWinners: Record<string, RoomDividendWinnerRecord>;
}

export interface RoomClaim {
  id: string;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  dividendId: DividendId;
  ticketId: number;
  markedNumbers: number[];
  claimedOnNumber: number;
  clientStatus: "valid" | "bogey";
  serverStatus: "pending" | "approved" | "tie_split" | "bogey" | "rejected";
  reason?: string;
  createdAt: number;
}

export interface RoomReaction {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  text?: string;
  createdAt: number;
}

export interface RoomSnapshot {
  meta: RoomMeta;
  players: Record<string, RoomPlayer>;
  tickets: Record<string, Ticket[]>;
  gameState: RoomGameState;
  claims: Record<string, RoomClaim>;
  reactions: Record<string, RoomReaction>;
}

export interface PersistedRoomSession {
  roomCode: string;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  manuallyMarkedByTicket: Record<number, number[]>;
}

const SESSION_STORAGE_KEY = "fullhouse:roomSession:v1";

function requireDb() {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Firebase Realtime Database is not initialized.");
  }
  return db;
}

export function loadPersistedSession(): PersistedRoomSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedRoomSession;
  } catch {
    return null;
  }
}

export function savePersistedSession(session: PersistedRoomSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function savePersistedMarks(
  roomCode: string,
  playerId: string,
  marksByTicket: Record<number, number[]>,
): void {
  const existing = loadPersistedSession();
  if (!existing || existing.roomCode !== roomCode || existing.playerId !== playerId) {
    return;
  }
  savePersistedSession({
    ...existing,
    manuallyMarkedByTicket: marksByTicket,
  });
}

export function buildRoomShareUrl(roomCode: string): string {
  if (typeof window === "undefined") return `/?room=${roomCode}`;
  return `${window.location.origin}/?room=${roomCode}`;
}

/**
 * Encodes `null` cells as `0` so Firebase Realtime Database preserves all 3x9 positions.
 */
export function encodeTicketGrid(grid: TicketGrid): number[][] {
  return grid.map((row) => row.map((cell) => (cell === null ? 0 : cell)));
}

export function decodeTicketGrid(raw: unknown): TicketGrid {
  const rowList = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Object.values(raw as Record<string, unknown>)
      : [];

  return [0, 1, 2].map((r) => {
    const rawRow = rowList[r];
    const cells = Array.isArray(rawRow)
      ? rawRow
      : rawRow && typeof rawRow === "object"
        ? Object.values(rawRow as Record<string, unknown>)
        : [];
    return [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
      const val = cells[c];
      return typeof val === "number" && val >= 1 && val <= 90 ? val : null;
    });
  });
}

function toArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (val && typeof val === "object") {
    return Object.values(val as Record<string, T>);
  }
  return [];
}

function buildDefaultActiveDividends(): Record<string, RoomDividendConfig> {
  const map: Record<string, RoomDividendConfig> = {};
  for (const d of DEFAULT_DIVIDENDS) {
    map[d.id] = {
      id: d.id,
      name: d.name,
      ...(d.hindi ? { hindi: d.hindi } : {}),
      prize: d.prize,
      enabled: d.enabled,
    };
  }
  return map;
}

export function orderedRoomDividends(meta: RoomMeta | null | undefined): Dividend[] {
  const source = meta?.activeDividends ?? {};
  return ALL_DIVIDEND_IDS.map((id) => {
    const item = source[id];
    const fallback = DEFAULT_DIVIDENDS.find((d) => d.id === id)!;
    if (!item) return { ...fallback };
    return {
      id,
      name: item.name,
      ...(item.hindi ? { hindi: item.hindi } : {}),
      prize: item.prize,
      enabled: item.enabled,
    };
  });
}

function normalizeTicketRecord(rawTickets: unknown): Record<string, Ticket[]> {
  const out: Record<string, Ticket[]> = {};
  if (!rawTickets || typeof rawTickets !== "object") return out;

  for (const [playerId, listRaw] of Object.entries(rawTickets as Record<string, unknown>)) {
    const list = toArray<{ id?: number; rows?: unknown }>(listRaw);
    out[playerId] = list.map((item, idx) => ({
      id: typeof item?.id === "number" ? item.id : 1001 + idx,
      rows: decodeTicketGrid(item?.rows),
    }));
  }
  return out;
}

function normalizeSnapshot(roomCode: string, raw: unknown): RoomSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawMeta = obj["meta"] as Partial<RoomMeta> | undefined;
  if (!rawMeta || !rawMeta.hostId) return null;

  const meta: RoomMeta = {
    roomCode: rawMeta.roomCode ?? roomCode,
    hostId: rawMeta.hostId,
    mode: rawMeta.mode ?? "auto_caller",
    voiceMode: rawMeta.voiceMode ?? "hi",
    callIntervalSec: rawMeta.callIntervalSec ?? 6,
    maxTicketsPerPlayer: rawMeta.maxTicketsPerPlayer ?? 3,
    bogeyRule: rawMeta.bogeyRule ?? "standard",
    tieRule: rawMeta.tieRule ?? "split_same_number",
    unluckyThresholdCalls: rawMeta.unluckyThresholdCalls ?? 15,
    status: rawMeta.status ?? "lobby",
    activeDividends: rawMeta.activeDividends ?? buildDefaultActiveDividends(),
    ...(rawMeta.createdAt !== undefined ? { createdAt: rawMeta.createdAt } : {}),
  };

  const rawGame = (obj["gameState"] as Record<string, unknown> | undefined) ?? {};
  const calledNumbers = toArray<number>(rawGame["calledNumbers"]).filter(
    (n) => typeof n === "number" && n >= 1 && n <= 90,
  );
  const currentNumber =
    typeof rawGame["currentNumber"] === "number"
      ? rawGame["currentNumber"]
      : calledNumbers.length > 0
        ? (calledNumbers[calledNumbers.length - 1] ?? null)
        : null;

  const rawWinners =
    (rawGame["dividendWinners"] as Record<string, RoomDividendWinnerRecord> | undefined) ?? {};
  const dividendWinners: Record<string, RoomDividendWinnerRecord> = {};
  for (const [divId, rec] of Object.entries(rawWinners)) {
    if (!rec) continue;
    dividendWinners[divId] = {
      winners: toArray<DividendWinnerEntry>(rec.winners),
      claimedOnNumber: rec.claimedOnNumber,
      finalizedAt: rec.finalizedAt,
    };
  }

  const gameState: RoomGameState = {
    calledNumbers,
    currentNumber,
    paused: Boolean(rawGame["paused"]),
    pauseUntilMs: typeof rawGame["pauseUntilMs"] === "number" ? rawGame["pauseUntilMs"] : 0,
    lastEvent: (rawGame["lastEvent"] as RoomBroadcastEvent | null | undefined) ?? null,
    dividendWinners,
  };

  return {
    meta,
    players: (obj["players"] as Record<string, RoomPlayer> | undefined) ?? {},
    tickets: normalizeTicketRecord(obj["tickets"]),
    gameState,
    claims: (obj["claims"] as Record<string, RoomClaim> | undefined) ?? {},
    reactions: (obj["reactions"] as Record<string, RoomReaction> | undefined) ?? {},
  };
}

export function subscribeRoom(
  roomCode: string,
  onData: (snapshot: RoomSnapshot | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    onData(null);
    return () => {};
  }
  const roomRef = ref(db, `rooms/${roomCode}`);
  return onValue(
    roomRef,
    (snap) => {
      onData(normalizeSnapshot(roomCode, snap.val()));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function setupPlayerPresence(roomCode: string, playerId: string): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) return () => {};

  const connectedRef = ref(db, ".info/connected");
  const onlineRef = ref(db, `rooms/${roomCode}/players/${playerId}/online`);

  return onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;
    void onDisconnect(onlineRef)
      .set(false)
      .then(() => set(onlineRef, true))
      .catch(() => {});
  });
}

export async function createRoom(params: {
  mode: RoomMode;
  playerName: string;
  playerAvatar: string;
}): Promise<{ roomCode: string; playerId: string }> {
  const db = requireDb();
  const user = await ensureSignedIn();
  if (!user) throw new Error("Unable to sign in anonymously with Firebase.");

  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await get(ref(db, `rooms/${roomCode}/meta`));
    if (!existing.exists()) break;
    roomCode = generateRoomCode();
  }

  const cleanName = params.playerName.trim() || "Host";
  const maxTicketsPerPlayer = 3;

  const meta: RoomMeta = {
    roomCode,
    hostId: user.uid,
    mode: params.mode,
    voiceMode: "hi",
    callIntervalSec: 6,
    maxTicketsPerPlayer,
    bogeyRule: "standard",
    tieRule: "split_same_number",
    unluckyThresholdCalls: 15,
    status: "lobby",
    activeDividends: buildDefaultActiveDividends(),
  };

  await set(ref(db, `rooms/${roomCode}`), {
    meta: {
      ...meta,
      createdAt: serverTimestamp(),
    },
    players: {
      [user.uid]: {
        id: user.uid,
        name: cleanName,
        avatar: params.playerAvatar || "🦚",
        ticketCount: maxTicketsPerPlayer,
        online: true,
        isHost: true,
        joinedAt: serverTimestamp(),
        lockedUntilCallCount: 0,
      },
    },
    gameState: {
      currentNumber: null,
      paused: false,
      pauseUntilMs: 0,
    },
  });

  savePersistedSession({
    roomCode,
    playerId: user.uid,
    playerName: cleanName,
    playerAvatar: params.playerAvatar || "🦚",
    manuallyMarkedByTicket: {},
  });

  return { roomCode, playerId: user.uid };
}

export async function joinRoom(params: {
  roomCode: string;
  playerName: string;
  playerAvatar: string;
}): Promise<{ roomCode: string; playerId: string }> {
  const db = requireDb();
  const user = await ensureSignedIn();
  if (!user) throw new Error("Unable to sign in anonymously with Firebase.");

  const cleanCode = params.roomCode.trim();
  const metaSnap = await get(ref(db, `rooms/${cleanCode}/meta`));
  if (!metaSnap.exists()) {
    throw new Error(`Room ${cleanCode} was not found. Check the 6-digit code.`);
  }

  const meta = metaSnap.val() as RoomMeta;
  const cleanName = params.playerName.trim() || "Player";
  const playerRef = ref(db, `rooms/${cleanCode}/players/${user.uid}`);
  const existingPlayerSnap = await get(playerRef);
  const existingPlayer = existingPlayerSnap.exists()
    ? (existingPlayerSnap.val() as RoomPlayer)
    : null;

  const ticketCount = existingPlayer?.ticketCount ?? meta.maxTicketsPerPlayer ?? 3;

  await update(playerRef, {
    id: user.uid,
    name: cleanName,
    avatar: params.playerAvatar || "🪔",
    ticketCount,
    online: true,
    isHost: meta.hostId === user.uid,
    joinedAt: existingPlayer?.joinedAt ?? serverTimestamp(),
    lockedUntilCallCount: existingPlayer?.lockedUntilCallCount ?? 0,
  });

  // If joining an already-started room without tickets yet, deal fresh non-overlapping tickets
  if (meta.status === "playing" || meta.status === "paused") {
    const ticketSnap = await get(ref(db, `rooms/${cleanCode}/tickets/${user.uid}`));
    if (!ticketSnap.exists()) {
      const sheet = generateFullSheet();
      const dealt = sheet.slice(0, Math.min(6, Math.max(1, ticketCount))).map((grid, idx) => ({
        id: 2001 + idx,
        rows: encodeTicketGrid(grid),
      }));
      await set(ref(db, `rooms/${cleanCode}/tickets/${user.uid}`), dealt);
    }
  }

  const existingSession = loadPersistedSession();
  const preservedMarks =
    existingSession &&
    existingSession.roomCode === cleanCode &&
    existingSession.playerId === user.uid
      ? existingSession.manuallyMarkedByTicket
      : {};

  savePersistedSession({
    roomCode: cleanCode,
    playerId: user.uid,
    playerName: cleanName,
    playerAvatar: params.playerAvatar || "🪔",
    manuallyMarkedByTicket: preservedMarks,
  });

  return { roomCode: cleanCode, playerId: user.uid };
}

export async function updateRoomMeta(
  roomCode: string,
  patch: Partial<RoomMeta>,
): Promise<void> {
  const db = requireDb();
  await update(ref(db, `rooms/${roomCode}/meta`), patch);
}

/**
 * Host deals freshly generated non-overlapping Full Sheet tickets to all players
 * and starts the live room.
 */
export async function startRoomGame(
  roomCode: string,
  metaOverride?: Partial<RoomMeta>,
): Promise<void> {
  const db = requireDb();
  if (metaOverride) {
    await update(ref(db, `rooms/${roomCode}/meta`), metaOverride);
  }

  const roomSnap = await get(ref(db, `rooms/${roomCode}`));
  const snapshot = normalizeSnapshot(roomCode, roomSnap.val());
  if (!snapshot) throw new Error("Room not found.");

  const playerIds = Object.keys(snapshot.players);
  const perPlayerCount = Math.min(6, Math.max(1, snapshot.meta.maxTicketsPerPlayer || 3));

  let currentSheet = generateFullSheet();
  let offset = 0;
  let nextTicketId = 1001;

  const ticketsByPlayer: Record<string, { id: number; rows: number[][] }[]> = {};
  const playerResetUpdates: Record<string, unknown> = {};

  for (const pid of playerIds) {
    const playerTickets: { id: number; rows: number[][] }[] = [];
    for (let k = 0; k < perPlayerCount; k++) {
      if (offset >= currentSheet.length) {
        currentSheet = generateFullSheet();
        offset = 0;
      }
      const grid = currentSheet[offset++]!;
      playerTickets.push({
        id: nextTicketId++,
        rows: encodeTicketGrid(grid),
      });
    }
    ticketsByPlayer[pid] = playerTickets;
    playerResetUpdates[`players/${pid}/ticketCount`] = perPlayerCount;
    playerResetUpdates[`players/${pid}/lockedUntilCallCount`] = 0;
    playerResetUpdates[`players/${pid}/disqualifiedDividends`] = null;
  }

  const startEvent: RoomBroadcastEvent = {
    id: `start-${Date.now()}`,
    type: "start",
    title: "Game Started",
    subtitle: "Eyes down, tickets ready!",
    createdAt: Date.now(),
  };

  await update(ref(db, `rooms/${roomCode}`), {
    ...playerResetUpdates,
    tickets: ticketsByPlayer,
    claims: null,
    reactions: null,
    "meta/status": "playing",
    gameState: {
      calledNumbers: [],
      currentNumber: null,
      paused: false,
      pauseUntilMs: 0,
      dividendWinners: null,
      lastEvent: startEvent,
    },
  });
}

export async function hostDrawNextNumber(
  roomCode: string,
  currentCalledNumbers: readonly number[],
): Promise<number | null> {
  const db = requireDb();
  const calledSet = new Set(currentCalledNumbers);
  const remainingPool: number[] = [];
  for (let n = 1; n <= 90; n++) {
    if (!calledSet.has(n)) remainingPool.push(n);
  }
  if (remainingPool.length === 0) return null;

  const { number, remaining } = drawNextNumber(remainingPool);
  const nextCalls = [...currentCalledNumbers, number];

  const updates: Record<string, unknown> = {
    "gameState/calledNumbers": nextCalls,
    "gameState/currentNumber": number,
    "gameState/pauseUntilMs": 0,
  };

  if (remaining.length === 0) {
    updates["meta/status"] = "finished";
    updates["gameState/lastEvent"] = {
      id: `gameover-${Date.now()}`,
      type: "gameover",
      title: "All 90 Numbers Called",
      subtitle: "Game complete!",
      createdAt: Date.now(),
    } satisfies RoomBroadcastEvent;
  }

  await update(ref(db, `rooms/${roomCode}`), updates);
  return number;
}

export async function hostSetPaused(roomCode: string, paused: boolean): Promise<void> {
  const db = requireDb();
  const updates: Record<string, unknown> = {
    "gameState/paused": paused,
    "meta/status": paused ? "paused" : "playing",
  };
  if (paused) {
    updates["gameState/lastEvent"] = {
      id: `pause-${Date.now()}`,
      type: "pause",
      title: "Game Paused",
      subtitle: "Paused by host",
      createdAt: Date.now(),
    } satisfies RoomBroadcastEvent;
  }
  await update(ref(db, `rooms/${roomCode}`), updates);
}

export async function sendRoomReaction(params: {
  roomCode: string;
  playerId: string;
  playerName: string;
  emoji: string;
  text?: string;
}): Promise<void> {
  const db = requireDb();
  const reactionsRef = ref(db, `rooms/${params.roomCode}/reactions`);
  const newRef = push(reactionsRef);
  const id = newRef.key ?? `r-${Date.now()}`;
  await set(newRef, {
    id,
    playerId: params.playerId,
    playerName: params.playerName,
    emoji: params.emoji,
    ...(params.text ? { text: params.text } : {}),
    createdAt: serverTimestamp(),
  });
}

export async function submitRoomClaim(params: {
  roomCode: string;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  dividendId: DividendId;
  ticketId: number;
  markedNumbers: number[];
  claimedOnNumber: number;
  clientStatus: "valid" | "bogey";
}): Promise<string> {
  const db = requireDb();
  const claimsRef = ref(db, `rooms/${params.roomCode}/claims`);
  const newRef = push(claimsRef);
  const id = newRef.key ?? `c-${Date.now()}`;

  await set(newRef, {
    id,
    playerId: params.playerId,
    playerName: params.playerName,
    playerAvatar: params.playerAvatar,
    dividendId: params.dividendId,
    ticketId: params.ticketId,
    markedNumbers: params.markedNumbers,
    claimedOnNumber: params.claimedOnNumber,
    clientStatus: params.clientStatus,
    serverStatus: "pending",
    createdAt: serverTimestamp(),
  });

  return id;
}

/**
 * Authoritative Host processor: verifies pending claims against room `calledNumbers`,
 * player's dealt tickets, tie rules (`split_same_number` / `fastest_finger`), and
 * Bogey penalties (`gentle` / `standard` / `strict`).
 */
export async function processPendingClaimsAsHost(snapshot: RoomSnapshot): Promise<void> {
  const db = requireDb();
  const { meta, gameState, players, tickets, claims } = snapshot;

  const pendingClaims = Object.values(claims)
    .filter((c) => c.serverStatus === "pending")
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));

  if (pendingClaims.length === 0) return;

  const calledNumbers = gameState.calledNumbers;
  const dividendWinners = { ...gameState.dividendWinners };

  for (const claim of pendingClaims) {
    const divConfig = meta.activeDividends[claim.dividendId];
    const divName = divConfig?.name ?? claim.dividendId;
    const divPrize = divConfig?.prize ?? 0;
    const player = players[claim.playerId];
    const playerTickets = tickets[claim.playerId] ?? [];

    // Check active player lock or strict disqualification
    const lockUntil = player?.lockedUntilCallCount ?? 0;
    const isLocked = lockUntil > calledNumbers.length;
    const isDisq = Boolean(player?.disqualifiedDividends?.[claim.dividendId]);

    if (!divConfig || !divConfig.enabled || isLocked || isDisq) {
      await update(ref(db, `rooms/${meta.roomCode}/claims/${claim.id}`), {
        serverStatus: "rejected",
        reason: isLocked
          ? `Player locked until call #${lockUntil}.`
          : isDisq
            ? `Disqualified from ${divName}.`
            : `${divName} is not active.`,
      });
      continue;
    }

    // Authoritative verification on the player's dealt ticket(s)
    let verification;
    if (claim.dividendId === "halfSheet" || claim.dividendId === "fullSheet") {
      verification = verifyDividend(
        claim.dividendId,
        playerTickets.map((t) => t.rows),
        calledNumbers,
        {
          markedNumbers: claim.markedNumbers,
          unluckyThreshold: meta.unluckyThresholdCalls,
        },
      );
    } else {
      const targetTicket =
        playerTickets.find((t) => t.id === claim.ticketId) ?? playerTickets[0];
      if (!targetTicket) {
        await update(ref(db, `rooms/${meta.roomCode}/claims/${claim.id}`), {
          serverStatus: "rejected",
          reason: "Claimed ticket not found in room.",
        });
        continue;
      }
      verification = verifyDividend(claim.dividendId, targetTicket.rows, calledNumbers, {
        markedNumbers: claim.markedNumbers,
        unluckyThreshold: meta.unluckyThresholdCalls,
      });
    }

    // Enforce same-current-number rule even if a claim arrived after next draw
    if (
      verification.status === "valid" &&
      claim.dividendId !== "unlucky" &&
      claim.claimedOnNumber !== gameState.currentNumber
    ) {
      await update(ref(db, `rooms/${meta.roomCode}/claims/${claim.id}`), {
        serverStatus: "rejected",
        reason: "Missed the call! Claim arrived after the next number was drawn.",
      });
      continue;
    }

    if (verification.status === "unmarked" || verification.status === "late_claim") {
      await update(ref(db, `rooms/${meta.roomCode}/claims/${claim.id}`), {
        serverStatus: "rejected",
        reason: verification.reason,
      });
      continue;
    }

    if (verification.status === "bogey") {
      let penaltyText = "Warning issued — check your ticket numbers carefully.";
      const playerUpdates: Record<string, unknown> = {};

      if (meta.bogeyRule === "standard") {
        const until = calledNumbers.length + 3;
        penaltyText = `${claim.playerName} locked for the next 3 calls.`;
        playerUpdates[`players/${claim.playerId}/lockedUntilCallCount`] = until;
      } else if (meta.bogeyRule === "strict") {
        penaltyText = `${claim.playerName} disqualified from claiming ${divName}.`;
        playerUpdates[`players/${claim.playerId}/disqualifiedDividends/${claim.dividendId}`] = true;
      }

      const bogeyEvent: RoomBroadcastEvent = {
        id: `bogey-${claim.id}`,
        type: "bogey",
        title: "BOGEY!",
        subtitle: verification.reason,
        playerName: claim.playerName,
        prizeName: divName,
        reason: verification.reason,
        penaltyText,
        createdAt: Date.now(),
      };

      await update(ref(db, `rooms/${meta.roomCode}`), {
        ...playerUpdates,
        [`claims/${claim.id}/serverStatus`]: "bogey",
        [`claims/${claim.id}/reason`]: verification.reason,
        "gameState/lastEvent": bogeyEvent,
      });
      continue;
    }

    // Valid claim — apply tieRule
    const existingRecord = dividendWinners[claim.dividendId];
    if (!existingRecord || existingRecord.winners.length === 0) {
      const entry: DividendWinnerEntry = {
        playerId: claim.playerId,
        name: claim.playerName,
        avatar: claim.playerAvatar,
        amount: divPrize,
        claimedOnNumber: claim.claimedOnNumber,
        timestamp: Date.now(),
      };
      const record: RoomDividendWinnerRecord = {
        winners: [entry],
        claimedOnNumber: claim.claimedOnNumber,
        finalizedAt: Date.now(),
      };
      dividendWinners[claim.dividendId] = record;

      const isFullHouse =
        claim.dividendId === "fullHouse1" ||
        claim.dividendId === "fullHouse2" ||
        claim.dividendId === "fullHouse3";

      const winEvent: RoomBroadcastEvent = {
        id: `win-${claim.id}`,
        type: isFullHouse ? "fullhouse" : "valid_win",
        title: divName,
        subtitle: verification.reason,
        prizeName: divName,
        amount: divPrize,
        winners: [claim.playerName],
        reason: verification.reason,
        createdAt: Date.now(),
      };

      await update(ref(db, `rooms/${meta.roomCode}`), {
        [`claims/${claim.id}/serverStatus`]: "approved",
        [`claims/${claim.id}/reason`]: verification.reason,
        [`gameState/dividendWinners/${claim.dividendId}`]: record,
        "gameState/lastEvent": winEvent,
        "gameState/pauseUntilMs": Date.now() + 5000,
      });
    } else if (
      meta.tieRule === "split_same_number" &&
      existingRecord.claimedOnNumber === claim.claimedOnNumber &&
      !existingRecord.winners.some((w) => w.playerId === claim.playerId)
    ) {
      const combinedCount = existingRecord.winners.length + 1;
      const splitAmount = Math.round(divPrize / combinedCount);
      const updatedWinners: DividendWinnerEntry[] = [
        ...existingRecord.winners.map((w) => ({ ...w, amount: splitAmount })),
        {
          playerId: claim.playerId,
          name: claim.playerName,
          avatar: claim.playerAvatar,
          amount: splitAmount,
          claimedOnNumber: claim.claimedOnNumber,
          timestamp: Date.now(),
        },
      ];
      const record: RoomDividendWinnerRecord = {
        winners: updatedWinners,
        claimedOnNumber: existingRecord.claimedOnNumber,
        finalizedAt: Date.now(),
      };
      dividendWinners[claim.dividendId] = record;

      const tieEvent: RoomBroadcastEvent = {
        id: `tie-${claim.id}`,
        type: "tie_split",
        title: `${divName} (Tie Split!)`,
        subtitle: `Split ${updatedWinners.length} ways on #${claim.claimedOnNumber}`,
        prizeName: divName,
        amount: divPrize,
        winners: updatedWinners.map((w) => w.name),
        reason: `Multiple valid claims on #${claim.claimedOnNumber} — prize split!`,
        createdAt: Date.now(),
      };

      await update(ref(db, `rooms/${meta.roomCode}`), {
        [`claims/${claim.id}/serverStatus`]: "tie_split",
        [`claims/${claim.id}/reason`]: tieEvent.reason,
        [`gameState/dividendWinners/${claim.dividendId}`]: record,
        "gameState/lastEvent": tieEvent,
        "gameState/pauseUntilMs": Date.now() + 5000,
      });
    } else {
      await update(ref(db, `rooms/${meta.roomCode}/claims/${claim.id}`), {
        serverStatus: "rejected",
        reason: `${divName} was already claimed (${meta.tieRule === "fastest_finger" ? "Fastest Finger" : "earlier call"}).`,
      });
    }
  }
}
