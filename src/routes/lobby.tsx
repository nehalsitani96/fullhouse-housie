import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Copy, MessageCircle, Play, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { TopBar } from "@/components/fh/TopBar";
import { Logo } from "@/components/fh/Logo";
import { HowToPlayModal } from "@/components/fh/HowToPlayModal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { audioManager, type AudioLang } from "@/engine/audioManager";
import { ensureSignedIn } from "@/lib/firebase";
import { type BogeyRule } from "@/lib/housie";
import {
  buildRoomShareUrl,
  loadPersistedSession,
  orderedRoomDividends,
  setupPlayerPresence,
  startRoomGame,
  subscribeRoom,
  updateRoomMeta,
  type RoomDividendConfig,
  type RoomMode,
  type RoomSnapshot,
  type RoomTieRule,
} from "@/lib/roomService";

export const Route = createFileRoute("/lobby")({
  validateSearch: (search: Record<string, unknown>): { room?: string } => {
    const raw = search["room"];
    return typeof raw === "string" && raw.trim().length > 0 ? { room: raw.trim() } : {};
  },
  head: () => ({
    meta: [
      { title: "Lobby — FullHouse" },
      { name: "description", content: "Waiting room: share the room code, set dividends and start the Housie game." },
      { property: "og:title", content: "Lobby — FullHouse" },
      { property: "og:description", content: "Join my FullHouse Housie room." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Lobby,
});

function Seg<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-1 rounded-xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, l]) => (
        <button
          key={v}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={`rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-60 ${
            value === v ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Lobby() {
  const navigate = useNavigate();
  const { room: searchRoom } = Route.useSearch();
  const [roomCode, setRoomCode] = useState<string>("");
  const [playerId, setPlayerId] = useState<string>("");
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const persisted = loadPersistedSession();
    const resolvedCode = searchRoom ?? persisted?.roomCode ?? "";
    if (!resolvedCode) {
      navigate({ to: "/" });
      return;
    }
    setRoomCode(resolvedCode);

    let unsubRoom: (() => void) | undefined;
    let unsubPresence: (() => void) | undefined;
    let active = true;

    void ensureSignedIn().then((user) => {
      if (!active || !user) return;
      setPlayerId(user.uid);
      unsubPresence = setupPlayerPresence(resolvedCode, user.uid);
      unsubRoom = subscribeRoom(
        resolvedCode,
        (snap) => {
          setSnapshot(snap);
          if (snap && (snap.meta.status === "playing" || snap.meta.status === "paused")) {
            navigate({ to: "/game", search: { room: resolvedCode } });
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
  const players = useMemo(() => {
    const list = Object.values(snapshot?.players ?? {});
    return list.sort((a, b) => Number(b.isHost) - Number(a.isHost));
  }, [snapshot?.players]);

  const divs = useMemo(() => orderedRoomDividends(meta), [meta]);
  const activeDivCount = divs.filter((d) => d.enabled).length;

  const mode: RoomMode = meta?.mode ?? "auto_caller";
  const voice: AudioLang = meta?.voiceMode ?? "hi";
  const speed = meta?.callIntervalSec ?? 6;
  const tickets = meta?.maxTicketsPerPlayer ?? 3;
  const threshold = String(meta?.unluckyThresholdCalls ?? 15);
  const bogey: BogeyRule = meta?.bogeyRule ?? "standard";
  const tie: RoomTieRule = meta?.tieRule ?? "split_same_number";

  const patchMeta = (patch: Parameters<typeof updateRoomMeta>[1]) => {
    if (!roomCode || !isHost) return;
    void updateRoomMeta(roomCode, patch).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Failed to update room settings.");
    });
  };

  const patchDividend = (id: string, patch: Partial<RoomDividendConfig>) => {
    if (!meta || !isHost) return;
    const current = meta.activeDividends[id];
    if (!current) return;
    patchMeta({
      activeDividends: {
        ...meta.activeDividends,
        [id]: { ...current, ...patch },
      },
    });
  };

  const handleStartGame = async () => {
    if (!roomCode || !isHost) return;
    audioManager.unlockAudio();
    audioManager.setLanguage(voice);
    setStarting(true);
    try {
      await startRoomGame(roomCode);
      void audioManager.playEvent("start");
      navigate({ to: "/game", search: { room: roomCode } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start game.");
      setStarting(false);
    }
  };

  const shareUrl = buildRoomShareUrl(roomCode);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Join my FullHouse Housie room! Code: ${roomCode}\n${shareUrl}`,
  )}`;

  return (
    <div className="min-h-screen pb-28">
      <TopBar />
      <main className="mx-auto max-w-md space-y-4 px-4 pt-4">
        <section className="bg-hero rounded-3xl p-5 text-center text-primary-foreground shadow-xl">
          <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest opacity-80">
            <Logo className="h-6 w-6" /> Room Code
          </div>
          <div className="mt-2 flex justify-center gap-1.5">
            {(roomCode || "------").split("").map((d, i) => (
              <span key={i} className="flex h-14 w-11 items-center justify-center rounded-xl bg-paper font-display text-3xl font-extrabold text-ink shadow-inner">{d}</span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                navigator.clipboard?.writeText(shareUrl);
                toast.success("Room link & code copied!");
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary-foreground/15 py-2.5 text-sm font-semibold"
            >
              <Copy className="h-4 w-4" /> Copy Invite
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 rounded-xl bg-success py-2.5 text-sm font-semibold text-primary-foreground"
            >
              <MessageCircle className="h-4 w-4" /> Share on WhatsApp
            </a>
          </div>
          <div className="mt-3 flex justify-center">
            <HowToPlayModal variant="hero" />
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Players</h2>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-success">
              <span className="h-2 w-2 animate-pulse rounded-full bg-success" />{" "}
              {players.filter((p) => p.online).length} live
            </span>
          </div>
          <ul className="mt-2 divide-y divide-border">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-xl">
                  {p.avatar}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card ${
                      p.online ? "bg-success" : "bg-muted-foreground/40"
                    }`}
                  />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {p.name}
                  {p.id === playerId && <span className="ml-1 text-xs text-muted-foreground">(You)</span>}
                  {p.isHost && (
                    <span className="ml-2 rounded-full bg-accent/25 px-2 py-0.5 text-[10px] font-bold text-foreground">
                      HOST
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">🎟️ {tickets}</span>
              </li>
            ))}
            {players.length === 0 && (
              <li className="py-3 text-center text-xs text-muted-foreground">Connecting to room...</li>
            )}
          </ul>
        </section>

        <section className="rounded-3xl border border-border bg-card px-4">
          <div className="flex items-center justify-between pt-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold">
              <Settings2 className="h-5 w-5 text-accent" /> Host Settings
            </div>
            {!isHost && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                View only
              </span>
            )}
          </div>
          <Accordion type="single" collapsible defaultValue="game">
            <AccordionItem value="game">
              <AccordionTrigger>Game & Caller</AccordionTrigger>
              <AccordionContent className="space-y-4">
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Game Mode</div>
                  <Seg
                    value={mode}
                    disabled={!isHost}
                    onChange={(v) => patchMeta({ mode: v })}
                    options={[["host_led", "Host-Led Live"], ["auto_caller", "Auto-Caller"]]}
                  />
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Caller Voice</div>
                  <Seg
                    value={voice}
                    disabled={!isHost}
                    onChange={(v) => patchMeta({ voiceMode: v })}
                    options={[["en", "Classic Club English"], ["hi", "Hinglish Masala"]]}
                  />
                </div>
                <div className={mode === "auto_caller" ? "" : "opacity-50"}>
                  <div className="mb-2 flex justify-between text-xs font-semibold text-muted-foreground">
                    <span>Call Speed</span>
                    <span className="text-foreground">{speed}s</span>
                  </div>
                  <Slider
                    min={3}
                    max={15}
                    step={1}
                    value={[speed]}
                    onValueChange={(v) => patchMeta({ callIntervalSec: v[0] ?? 6 })}
                    disabled={!isHost || mode !== "auto_caller"}
                  />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>Tickets per Player</span>
                    {tickets === 6 && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">
                        FULL SHEET
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        disabled={!isHost}
                        onClick={() => patchMeta({ maxTicketsPerPlayer: n })}
                        className={`rounded-xl py-2 font-display font-bold disabled:opacity-60 ${
                          tickets === n ? "bg-primary text-primary-foreground" : "bg-muted"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="divs">
              <AccordionTrigger>
                Dividends <span className="ml-auto mr-2 text-xs text-muted-foreground">{activeDivCount} of 18 on</span>
              </AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-1.5">
                  {divs.map((d) => (
                    <li
                      key={d.id}
                      className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl px-2 py-1.5 ${
                        d.enabled ? "bg-accent/10" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {d.name}
                          {d.hindi && <span className="text-muted-foreground"> · {d.hindi}</span>}
                        </div>
                        {d.id === "unlucky" && d.enabled && (
                          <label className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                            No hit by call
                            <Input
                              disabled={!isHost}
                              value={threshold}
                              onChange={(e) =>
                                patchMeta({
                                  unluckyThresholdCalls: Math.max(
                                    1,
                                    Math.min(90, Number.parseInt(e.target.value, 10) || 15),
                                  ),
                                })
                              }
                              className="h-6 w-12 px-1 text-xs"
                            />
                          </label>
                        )}
                      </div>
                      <Input
                        disabled={!isHost}
                        aria-label={`${d.name} prize`}
                        value={String(d.prize)}
                        onChange={(e) =>
                          patchDividend(d.id, {
                            prize: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                          })
                        }
                        className="h-8 w-16 text-right text-xs"
                      />
                      <Switch
                        disabled={!isHost}
                        checked={d.enabled}
                        onCheckedChange={(v) => patchDividend(d.id, { enabled: v })}
                        aria-label={d.name}
                      />
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="rules" className="border-b-0">
              <AccordionTrigger>Bogey & Tie Rules</AccordionTrigger>
              <AccordionContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-muted-foreground">Bogey (False Claim) Penalty</div>
                  {([
                    ["gentle", "Gentle", "Warning + buzzer"],
                    ["standard", "Standard", "Lock ticket for 3 calls"],
                    ["strict", "Strict", "Disqualify ticket for that prize"],
                  ] as const).map(([v, t, s]) => (
                    <button
                      key={v}
                      disabled={!isHost}
                      onClick={() => patchMeta({ bogeyRule: v })}
                      className={`flex w-full items-center justify-between rounded-xl border-2 px-3 py-2 text-left disabled:opacity-60 ${
                        bogey === v ? "border-destructive bg-destructive/10" : "border-border"
                      }`}
                    >
                      <span className="text-sm font-semibold">{t}</span>
                      <span className="text-xs text-muted-foreground">{s}</span>
                    </button>
                  ))}
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Same-Number Tie</div>
                  <Seg
                    value={tie}
                    disabled={!isHost}
                    onChange={(v) => patchMeta({ tieRule: v })}
                    options={[
                      ["split_same_number", "Split Prize"],
                      ["fastest_finger", "Fastest Finger Wins"],
                    ]}
                  />
                </div>
                <div className="rounded-xl bg-muted/70 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Traditional Rules:</span> Manual marking only (no auto-daub) and claims must be made on the completing number before the next call.
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-linear-to-t from-background via-background to-transparent px-4 pb-4 pt-6">
        {isHost ? (
          <button
            onClick={handleStartGame}
            disabled={starting || !snapshot}
            className="glow-gold mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-xl font-extrabold text-accent-foreground active:scale-[.98] disabled:opacity-60"
          >
            <Play className="h-5 w-5 fill-current" /> {starting ? "Dealing Tickets..." : "Start Game"}
          </button>
        ) : (
          <div className="mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-2xl border border-border bg-card py-4 text-sm font-semibold text-muted-foreground shadow-lg">
            ⏳ Waiting for host to deal tickets & start...
          </div>
        )}
      </div>
    </div>
  );
}
