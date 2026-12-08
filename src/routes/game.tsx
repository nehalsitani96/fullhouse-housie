import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Grid3x3,
  Lock,
  Pause,
  Play,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { TopBar } from "@/components/fh/TopBar";
import { Ball } from "@/components/fh/Ball";
import { TicketCard } from "@/components/fh/TicketCard";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { audioManager, type AudioLang } from "@/engine/audioManager";
import {
  LATE_CLAIM_MESSAGE,
  UNMARKED_CLAIM_MESSAGE,
  verifyDividend,
} from "@/engine/dividendVerifier";
import { ensureSignedIn } from "@/lib/firebase";
import { rhyme, type Dividend } from "@/lib/housie";
import {
  hostDrawNextNumber,
  hostSetPaused,
  loadPersistedSession,
  orderedRoomDividends,
  processPendingClaimsAsHost,
  savePersistedMarks,
  sendRoomReaction,
  setupPlayerPresence,
  submitRoomClaim,
  subscribeRoom,
  updateRoomMeta,
  type RoomBroadcastEvent,
  type RoomSnapshot,
} from "@/lib/roomService";

export const Route = createFileRoute("/game")({
  validateSearch: (search: Record<string, unknown>): { room?: string } => {
    const raw = search["room"];
    return typeof raw === "string" && raw.trim().length > 0 ? { room: raw.trim() } : {};
  },
  head: () => ({
    meta: [
      { title: "Live Game — FullHouse" },
      { name: "description", content: "Live Housie game: mark your tickets and claim dividends." },
      { property: "og:title", content: "Live Game — FullHouse" },
      { property: "og:description", content: "Live Housie with friends." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});

function Board({ called, latest }: { called: Set<number>; latest: number | null }) {
  return (
    <div className="grid grid-cols-10 gap-1">
      {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => (
        <div
          key={n}
          className={`relative flex aspect-square items-center justify-center rounded-md text-xs font-bold ${
            n === latest
              ? "bg-ball animate-pulse-ring text-ink ring-2 ring-glow"
              : called.has(n)
                ? "bg-accent text-accent-foreground"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {n}
        </div>
      ))}
    </div>
  );
}

type Celebrate =
  | {
      kind: "win";
      prize: string;
      amount: number;
      winners: string[];
      reason: string;
      isTieSplit: boolean;
    }
  | {
      kind: "bogey";
      who: string;
      prize: string;
      reason: string;
      penaltyText: string;
    }
  | null;

function Game() {
  const navigate = useNavigate();
  const { room: searchRoom } = Route.useSearch();

  const [roomCode, setRoomCode] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [hallEntered, setHallEntered] = useState(false);
  const [view, setView] = useState<"player" | "host">("player");
  const [voice, setVoice] = useState<AudioLang>("hi");
  const [muted, setMuted] = useState(false);
  const [hostAuto, setHostAuto] = useState(false);
  const [tab, setTab] = useState(0);
  const [marksByTicket, setMarksByTicket] = useState<Record<number, number[]>>({});
  const [celebrate, setCelebrate] = useState<Celebrate>(null);
  const [floats, setFloats] = useState<{ id: string; e: string; label?: string }[]>([]);

  const hallEnteredRef = useRef(false);
  const prevCallsCountRef = useRef<number | null>(null);
  const seenEventIdRef = useRef<string | null>(null);
  const seenReactionIdsRef = useRef<Set<string> | null>(null);
  const processingClaimsRef = useRef(false);
  const drawingRef = useRef(false);
  const nextDrawAtRef = useRef<number>(0);
  const snapshotRef = useRef<RoomSnapshot | null>(null);

  useEffect(() => {
    const persisted = loadPersistedSession();
    const resolvedCode = searchRoom ?? persisted?.roomCode ?? "";
    if (!resolvedCode) {
      navigate({ to: "/" });
      return;
    }
    setRoomCode(resolvedCode);

    let active = true;
    let unsubRoom: (() => void) | undefined;
    let unsubPresence: (() => void) | undefined;

    void ensureSignedIn().then((user) => {
      if (!active || !user) return;
      setPlayerId(user.uid);

      if (persisted && persisted.roomCode === resolvedCode && persisted.playerId === user.uid) {
        setMarksByTicket(persisted.manuallyMarkedByTicket ?? {});
      }

      unsubPresence = setupPlayerPresence(resolvedCode, user.uid);
      unsubRoom = subscribeRoom(
        resolvedCode,
        (snap) => {
          snapshotRef.current = snap;
          setSnapshot(snap);
          if (!snap) return;

          setVoice(snap.meta.voiceMode);
          audioManager.setLanguage(snap.meta.voiceMode);

          if (snap.meta.hostId === user.uid) {
            setHostAuto((prev) =>
              prevCallsCountRef.current === null
                ? snap.meta.mode === "auto_caller" && !snap.gameState.paused
                : prev,
            );
          }

          // Synchronized number-call audio on every connected device
          const count = snap.gameState.calledNumbers.length;
          if (prevCallsCountRef.current === null) {
            prevCallsCountRef.current = count;
          } else if (count > prevCallsCountRef.current) {
            prevCallsCountRef.current = count;
            const latestNum = snap.gameState.currentNumber;
            if (latestNum !== null && hallEnteredRef.current) {
              void audioManager.playNumber(latestNum);
            }
          }

          // Synchronized broadcast events (wins, tie-splits, bogeys, pause, gameover)
          const ev: RoomBroadcastEvent | null = snap.gameState.lastEvent;
          if (ev && ev.id !== seenEventIdRef.current) {
            const isInitialLoad = seenEventIdRef.current === null;
            seenEventIdRef.current = ev.id;

            if (!isInitialLoad) {
              if (hallEnteredRef.current) {
                void audioManager.playEvent(ev.type);
              }
              if (ev.type === "valid_win" || ev.type === "fullhouse" || ev.type === "tie_split") {
                setCelebrate({
                  kind: "win",
                  prize: ev.prizeName ?? ev.title,
                  amount: ev.amount ?? 0,
                  winners: ev.winners ?? [],
                  reason: ev.reason ?? ev.subtitle,
                  isTieSplit: ev.type === "tie_split",
                });
              } else if (ev.type === "bogey") {
                setCelebrate({
                  kind: "bogey",
                  who: ev.playerName ?? "Player",
                  prize: ev.prizeName ?? "Dividend",
                  reason: ev.reason ?? ev.subtitle,
                  penaltyText: ev.penaltyText ?? "Penalty applied.",
                });
              }
            }
          }

          // Live floating reactions across all players
          const reactionList = Object.values(snap.reactions);
          if (seenReactionIdsRef.current === null) {
            seenReactionIdsRef.current = new Set(reactionList.map((r) => r.id));
          } else {
            const newReactions = reactionList.filter((r) => !seenReactionIdsRef.current!.has(r.id));
            for (const r of newReactions) {
              seenReactionIdsRef.current.add(r.id);
              setFloats((f) => [
                ...f,
                { id: r.id, e: r.emoji, ...(r.text ? { label: `${r.playerName}: ${r.text}` } : {}) },
              ]);
              window.setTimeout(() => {
                setFloats((f) => f.filter((x) => x.id !== r.id));
              }, 1600);
            }
          }

          // Host processes any incoming pending claims authoritatively
          if (
            snap.meta.hostId === user.uid &&
            !processingClaimsRef.current &&
            Object.values(snap.claims).some((c) => c.serverStatus === "pending")
          ) {
            processingClaimsRef.current = true;
            void processPendingClaimsAsHost(snap).finally(() => {
              processingClaimsRef.current = false;
            });
          }
        },
        (err) => {
          toast.error(err.message);
        },
      );
    });

    return () => {
      active = false;
      unsubRoom?.();
      unsubPresence?.();
    };
  }, [searchRoom, navigate]);

  const meta = snapshot?.meta;
  const isHost = Boolean(meta && playerId && meta.hostId === playerId);
  const calls = snapshot?.gameState.calledNumbers ?? [];
  const called = useMemo(() => new Set(calls), [calls]);
  const latest = snapshot?.gameState.currentNumber ?? null;
  const myTickets = useMemo(
    () => (playerId ? (snapshot?.tickets[playerId] ?? []) : []),
    [snapshot?.tickets, playerId],
  );
  const currentTicket = myTickets[tab] ?? myTickets[0];
  const myPlayer = playerId ? snapshot?.players[playerId] : undefined;
  const onlinePlayersCount = useMemo(
    () => Object.values(snapshot?.players ?? {}).filter((p) => p.online).length,
    [snapshot?.players],
  );

  const dividends = useMemo(
    () => orderedRoomDividends(meta).filter((d) => d.enabled),
    [meta],
  );

  const drawNext = useCallback(async () => {
    const snap = snapshotRef.current;
    if (!snap || !roomCode || snap.meta.hostId !== playerId || drawingRef.current) return;
    if (snap.gameState.calledNumbers.length >= 90) return;

    drawingRef.current = true;
    try {
      const drawn = await hostDrawNextNumber(roomCode, snap.gameState.calledNumbers);
      if (drawn !== null && hallEnteredRef.current) {
        void audioManager.playNumber(drawn);
      }
      nextDrawAtRef.current = Date.now() + (snap.meta.callIntervalSec || 6) * 1000;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to draw number.");
    } finally {
      drawingRef.current = false;
    }
  }, [roomCode, playerId]);

  // Host auto-caller loop (respecting callIntervalSec and 5s pauseUntilMs after valid wins)
  useEffect(() => {
    if (!isHost || !hostAuto || !snapshot || snapshot.gameState.paused || calls.length >= 90) {
      return;
    }

    if (nextDrawAtRef.current === 0) {
      nextDrawAtRef.current = Date.now() + (snapshot.meta.callIntervalSec || 6) * 1000;
    }

    const timer = window.setInterval(() => {
      const snap = snapshotRef.current;
      if (!snap || snap.gameState.paused || snap.gameState.calledNumbers.length >= 90) return;
      const now = Date.now();
      if (now >= nextDrawAtRef.current && now >= snap.gameState.pauseUntilMs) {
        void drawNext();
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [isHost, hostAuto, snapshot?.gameState.paused, snapshot?.meta.callIntervalSec, calls.length, drawNext]);

  const handleEnterHall = () => {
    audioManager.unlockAudio();
    audioManager.setLanguage(voice);
    hallEnteredRef.current = true;
    setHallEntered(true);
    if (latest !== null) {
      void audioManager.playNumber(latest);
    } else {
      void audioManager.playEvent("start");
    }
  };

  const handleVoiceChange = (nextVoice: AudioLang) => {
    audioManager.unlockAudio();
    setVoice(nextVoice);
    audioManager.setLanguage(nextVoice);
    if (isHost && roomCode) {
      void updateRoomMeta(roomCode, { voiceMode: nextVoice }).catch(() => {});
    }
  };

  const handleMuteToggle = () => {
    audioManager.unlockAudio();
    const nextMuted = !muted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);
  };

  const handleHostAutoToggle = () => {
    if (!isHost || !roomCode) return;
    audioManager.unlockAudio();
    const nextAuto = !hostAuto;
    setHostAuto(nextAuto);
    nextDrawAtRef.current = Date.now() + (meta?.callIntervalSec ?? 6) * 1000;
    void hostSetPaused(roomCode, !nextAuto);
  };

  const toggleDaub = (ticketId: number, n: number) => {
    audioManager.unlockAudio();
    setMarksByTicket((prev) => {
      const existing = new Set(prev[ticketId] ?? []);
      if (existing.has(n)) existing.delete(n);
      else existing.add(n);
      const next = { ...prev, [ticketId]: [...existing] };
      if (roomCode && playerId) {
        savePersistedMarks(roomCode, playerId, next);
      }
      return next;
    });
  };

  const allMarkedNumbers = useMemo(() => {
    const union = new Set<number>();
    for (const list of Object.values(marksByTicket)) {
      for (const n of list) union.add(n);
    }
    return union;
  }, [marksByTicket]);

  const handleClaimDividend = async (dividend: Dividend) => {
    audioManager.unlockAudio();
    if (!snapshot || !roomCode || !playerId || !currentTicket) return;

    const alreadyWon = snapshot.gameState.dividendWinners[dividend.id]?.winners.length;
    if (alreadyWon) return;

    if ((myPlayer?.lockedUntilCallCount ?? 0) > calls.length) {
      const rem = (myPlayer?.lockedUntilCallCount ?? 0) - calls.length;
      toast.error(`You are locked for ${rem} more call(s) due to a Bogey.`);
      return;
    }

    if (myPlayer?.disqualifiedDividends?.[dividend.id]) {
      toast.error(`You are disqualified from claiming ${dividend.name}.`);
      return;
    }

    const threshold = snapshot.meta.unluckyThresholdCalls ?? 15;
    const claimedOnNumber = latest ?? 0;

    if (dividend.id === "halfSheet" || dividend.id === "fullSheet") {
      const res = verifyDividend(
        dividend.id,
        myTickets.map((t) => t.rows),
        calls,
        { markedNumbers: allMarkedNumbers, unluckyThreshold: threshold },
      );

      if (res.status === "unmarked") {
        toast.warning(UNMARKED_CLAIM_MESSAGE);
        return;
      }
      if (res.status === "late_claim") {
        toast.warning(LATE_CLAIM_MESSAGE);
        return;
      }

      await submitRoomClaim({
        roomCode,
        playerId,
        playerName: myPlayer?.name ?? "Player",
        playerAvatar: myPlayer?.avatar ?? "🪔",
        dividendId: dividend.id,
        ticketId: currentTicket.id,
        markedNumbers: [...allMarkedNumbers],
        claimedOnNumber,
        clientStatus: res.status === "valid" ? "valid" : "bogey",
      });
      return;
    }

    const ordered = [currentTicket, ...myTickets.filter((t) => t.id !== currentTicket.id)];
    const checks = ordered.map((ticket) => {
      const ticketMarks = marksByTicket[ticket.id] ?? [];
      return {
        ticket,
        ticketMarks,
        res: verifyDividend(dividend.id, ticket.rows, calls, {
          markedNumbers: ticketMarks,
          unluckyThreshold: threshold,
        }),
      };
    });

    const validHit = checks.find((c) => c.res.status === "valid");
    if (validHit) {
      await submitRoomClaim({
        roomCode,
        playerId,
        playerName: myPlayer?.name ?? "Player",
        playerAvatar: myPlayer?.avatar ?? "🪔",
        dividendId: dividend.id,
        ticketId: validHit.ticket.id,
        markedNumbers: validHit.ticketMarks,
        claimedOnNumber,
        clientStatus: "valid",
      });
      return;
    }

    if (checks.some((c) => c.res.status === "unmarked")) {
      toast.warning(UNMARKED_CLAIM_MESSAGE);
      return;
    }

    if (checks.some((c) => c.res.status === "late_claim")) {
      toast.warning(LATE_CLAIM_MESSAGE);
      return;
    }

    const bogeyTarget = checks[0]!;
    await submitRoomClaim({
      roomCode,
      playerId,
      playerName: myPlayer?.name ?? "Player",
      playerAvatar: myPlayer?.avatar ?? "🪔",
      dividendId: dividend.id,
      ticketId: bogeyTarget.ticket.id,
      markedNumbers: bogeyTarget.ticketMarks,
      claimedOnNumber,
      clientStatus: "bogey",
    });
  };

  const handleReact = (emoji: string, text?: string) => {
    audioManager.unlockAudio();
    if (!roomCode || !playerId) return;
    void sendRoomReaction({
      roomCode,
      playerId,
      playerName: myPlayer?.name ?? "Player",
      emoji,
      ...(text ? { text } : {}),
    });
  };

  const callerSubtitle =
    latest !== null ? rhyme(latest, voice) : audioManager.getEventScript("start", voice);

  const toggleView = isHost ? (
    <div className="flex rounded-full bg-muted p-0.5 text-[11px] font-semibold">
      {(["player", "host"] as const).map((v) => (
        <button
          key={v}
          onClick={() => setView(v)}
          className={`rounded-full px-2.5 py-1.5 capitalize ${
            view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  ) : (
    <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold">
      <Users className="h-3.5 w-3.5 text-success" /> {onlinePlayersCount}
    </span>
  );

  const lockCallsLeft = Math.max(0, (myPlayer?.lockedUntilCallCount ?? 0) - calls.length);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <TopBar right={toggleView} />

      {/* Mobile & Safari audio unlock overlay */}
      {!hallEntered && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 px-6 backdrop-blur-md">
          <div className="bg-hero w-full max-w-sm rounded-3xl p-6 text-center text-primary-foreground shadow-2xl">
            <div className="text-4xl">🎙️ 🪔 🎟️</div>
            <h1 className="mt-3 font-display text-2xl font-extrabold">Room {roomCode}</h1>
            <p className="mt-1 text-sm opacity-90">
              {onlinePlayersCount} player(s) in the hall · {calls.length}/90 called
            </p>
            <button
              onClick={handleEnterHall}
              className="glow-gold mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-lg font-extrabold text-accent-foreground active:scale-[.98]"
            >
              <Volume2 className="h-5 w-5" /> Tap to Enter Hall & Enable Sound
            </button>
          </div>
        </div>
      )}

      {/* Caller strip */}
      <div className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-md items-center gap-3 px-3 py-2.5">
          {latest !== null ? (
            <Ball n={latest} />
          ) : (
            <div className="bg-ball glow-gold flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-glow font-display text-2xl font-extrabold text-ink">
              ?
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-sm font-semibold italic leading-snug text-glow">
              “{callerSubtitle}”
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              {calls.slice(-6, -1).reverse().map((n) => (
                <Ball key={n} n={n} size="sm" />
              ))}
              {calls.length === 0 && (
                <span className="text-[11px] opacity-80">
                  Room {roomCode || "------"} · 0 / 90 called
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            <div className="flex gap-1">
              <button
                onClick={() => handleVoiceChange(voice === "hi" ? "en" : "hi")}
                aria-label="Toggle caller language"
                className="flex h-8 items-center justify-center rounded-full bg-primary-foreground/15 px-2 text-[10px] font-extrabold uppercase"
              >
                {voice}
              </button>
              <button
                onClick={handleMuteToggle}
                aria-label={muted ? "Unmute" : "Mute"}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/15"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex gap-1">
              {isHost && (
                <button
                  onClick={handleHostAutoToggle}
                  aria-label={hostAuto ? "Pause auto-caller" : "Start auto-caller"}
                  className={`flex h-8 flex-1 items-center justify-center rounded-full px-2 text-[10px] font-bold ${
                    hostAuto ? "bg-success text-primary-foreground" : "bg-primary-foreground/15"
                  }`}
                >
                  {hostAuto ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              )}
              <Sheet>
                <SheetTrigger
                  aria-label="1-90 Board"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/15"
                >
                  <Grid3x3 className="h-4 w-4" />
                </SheetTrigger>
                <SheetContent side="bottom" className="rounded-t-3xl">
                  <SheetHeader>
                    <SheetTitle className="font-display">1–90 Board · {calls.length} called</SheetTitle>
                  </SheetHeader>
                  <div className="px-4 pb-6">
                    <Board called={called} latest={latest} />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pt-3 pb-2">
        {view === "player" || !isHost ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {myTickets.map((t, i) => (
                <button
                  key={t.id}
                  onClick={() => setTab(i)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    tab === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  Ticket {i + 1}
                  {lockCallsLeft > 0 && <Lock className="h-3 w-3 text-destructive" />}
                </button>
              ))}
              <span className="ml-auto text-[11px] font-semibold text-muted-foreground">
                Manual Marking
              </span>
            </div>

            {lockCallsLeft > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl bg-destructive/15 px-3 py-1.5 text-xs font-semibold text-destructive">
                <Lock className="h-3.5 w-3.5" />
                Bogey lock active for {lockCallsLeft} more call(s).
              </div>
            )}

            {currentTicket ? (
              <TicketCard
                ticket={currentTicket}
                marked={new Set(marksByTicket[currentTicket.id] ?? [])}
                onToggle={(n) => toggleDaub(currentTicket.id, n)}
              />
            ) : (
              <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                Waiting for tickets from host...
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <p className="text-[11px] text-muted-foreground">
                Tap numbers to mark · claim on completing call · {calls.length}/90
              </p>
              {isHost && (
                <button
                  onClick={() => void drawNext()}
                  disabled={calls.length >= 90}
                  className="shrink-0 rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground shadow disabled:opacity-50"
                >
                  + Call Next
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <button
                onClick={() => void drawNext()}
                disabled={calls.length >= 90}
                className="glow-gold flex items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-lg font-extrabold text-accent-foreground active:scale-[.98] disabled:opacity-50"
              >
                <Sparkles className="h-5 w-5" />
                {calls.length >= 90 ? "All 90 Called" : "Call Next Number"}
              </button>
              <button
                onClick={handleHostAutoToggle}
                className={`flex flex-col items-center justify-center rounded-2xl px-3 text-[11px] font-semibold ${
                  hostAuto ? "bg-success text-primary-foreground" : "bg-muted"
                }`}
              >
                {hostAuto ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                Auto {hostAuto ? "On" : "Off"}
              </button>
            </div>
            <div className="flex rounded-xl bg-muted p-1 text-xs font-semibold">
              {([["en", "English"], ["hi", "Hinglish"]] as const).map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => handleVoiceChange(v)}
                  className={`flex-1 rounded-lg py-1.5 ${
                    voice === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  🎙️ {l}
                </button>
              ))}
            </div>
            <div className="rounded-2xl border border-border bg-card p-2">
              <Board called={called} latest={latest} />
            </div>
          </>
        )}
      </main>

      {/* Bottom action bar */}
      <div className="border-t border-border bg-card">
        <div className="mx-auto max-w-md space-y-2 px-3 py-2">
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {dividends.map((d) => {
              const winRecord = snapshot?.gameState.dividendWinners[d.id];
              const winnerNames = winRecord?.winners.map((w) => w.name) ?? [];
              const won = winnerNames.length > 0;
              return (
                <button
                  key={d.id}
                  disabled={won}
                  onClick={() => void handleClaimDividend(d)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-left ${
                    won ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground shadow"
                  }`}
                >
                  <div className="text-xs font-bold">{d.hindi ?? d.name}</div>
                  <div className="text-[10px] opacity-80">
                    {won ? `✓ ${winnerNames.join(" & ")}` : `Claim · ${d.prize} pts`}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {["🔥", "👏", "😂", "😱"].map((e) => (
              <button
                key={e}
                onClick={() => handleReact(e)}
                className="h-9 w-9 shrink-0 rounded-full bg-muted text-lg active:scale-90"
              >
                {e}
              </button>
            ))}
            {["Wait!", "Slow down!", "Bogey!"].map((c) => (
              <button
                key={c}
                onClick={() => handleReact("💬", c)}
                className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold"
              >
                {c}
              </button>
            ))}
          </div>
          <Link
            to="/results"
            search={{ room: roomCode }}
            className="block text-center text-[11px] font-semibold text-muted-foreground underline"
          >
            End game → Summary
          </Link>
        </div>
      </div>

      {floats.map((f, i) => (
        <div
          key={f.id}
          className="animate-float-up pointer-events-none fixed bottom-28 z-50 flex items-center gap-1.5"
          style={{ left: `${15 + ((i * 19) % 55)}%` }}
        >
          <span className="text-4xl">{f.e}</span>
          {f.label && (
            <span className="rounded-full bg-card/95 px-2.5 py-1 text-xs font-semibold shadow">
              {f.label}
            </span>
          )}
        </div>
      ))}

      {/* Celebration / bogey */}
      <Dialog open={celebrate !== null} onOpenChange={(o) => !o && setCelebrate(null)}>
        <DialogContent className="max-w-sm overflow-hidden rounded-3xl p-0">
          {celebrate?.kind === "win" && (
            <div className="bg-hero p-6 text-center text-primary-foreground">
              <div className="text-3xl">🎊 🪔 🎊</div>
              <Trophy className="mx-auto mt-2 h-16 w-16 animate-bounce text-glow" />
              <DialogTitle className="mt-2 font-display text-3xl font-extrabold">
                {celebrate.prize}!
              </DialogTitle>
              <div className="mt-1 text-glow">
                {celebrate.amount} points
                {celebrate.isTieSplit && celebrate.winners.length > 1 && ` · split ${celebrate.winners.length} ways`}
              </div>
              <p className="mt-2 text-xs opacity-85">{celebrate.reason}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {celebrate.winners.map((w) => (
                  <span key={w} className="rounded-full bg-primary-foreground/15 px-4 py-1.5 font-semibold">
                    🏆 {w}
                    {celebrate.winners.length > 1 &&
                      ` · ${Math.round(celebrate.amount / celebrate.winners.length)}`}
                  </span>
                ))}
              </div>
              <button
                onClick={() => setCelebrate(null)}
                className="mt-5 w-full rounded-2xl bg-accent py-3 font-bold text-accent-foreground"
              >
                Badhai ho! Continue
              </button>
            </div>
          )}
          {celebrate?.kind === "bogey" && (
            <div className="p-6 text-center">
              <div className="animate-shake flex items-center justify-center gap-2 rounded-2xl bg-destructive py-4 font-display text-2xl font-extrabold text-destructive-foreground">
                <X className="h-7 w-7" /> BOGEY!
              </div>
              <DialogTitle className="mt-4 text-lg font-semibold">
                {celebrate.who} made a false claim on {celebrate.prize}
              </DialogTitle>
              <p className="mt-1 text-xs text-muted-foreground">{celebrate.reason}</p>
              <p className="mt-2 text-sm font-medium text-destructive">{celebrate.penaltyText}</p>
              <button onClick={() => setCelebrate(null)} className="mt-5 w-full rounded-2xl bg-muted py-3 font-semibold">
                Okay
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
