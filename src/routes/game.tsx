import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Grid3x3, Pause, Play, Sparkles, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { TopBar } from "@/components/fh/TopBar";
import { Ball } from "@/components/fh/Ball";
import { TicketCard } from "@/components/fh/TicketCard";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CALLED_SEED, DIVIDENDS, makeTicket, rhyme } from "@/lib/housie";

export const Route = createFileRoute("/game")({
  head: () => ({
    meta: [
      { title: "Live Game — FullHouse" },
      { name: "description", content: "Live Housie game: daub your tickets and claim dividends." },
      { property: "og:title", content: "Live Game — FullHouse" },
      { property: "og:description", content: "Live Housie with friends." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});

function Board({ called, latest }: { called: Set<number>; latest: number }) {
  return (
    <div className="grid grid-cols-10 gap-1">
      {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => (
        <div
          key={n}
          className={`relative flex aspect-square items-center justify-center rounded-md text-xs font-bold ${n === latest ? "bg-ball animate-pulse-ring text-ink ring-2 ring-glow" : called.has(n) ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}
        >
          {n}
        </div>
      ))}
    </div>
  );
}

type Celebrate = { kind: "win"; prize: string; amount: number; winners: string[] } | { kind: "bogey"; who: string; prize: string } | null;

function Game() {
  const [view, setView] = useState<"player" | "host">("player");
  const [calls, setCalls] = useState<number[]>(CALLED_SEED);
  const [voice, setVoice] = useState<"en" | "hi">("hi");
  const [muted, setMuted] = useState(false);
  const [auto, setAuto] = useState(false);
  const [autoDaub, setAutoDaub] = useState(false);
  const [tab, setTab] = useState(0);
  const tickets = useMemo(() => [makeTicket(1047, 7), makeTicket(1048, 21), makeTicket(1049, 99)], []);
  const [marked, setMarked] = useState<Set<number>>(() => new Set([12, 33, 7, 58]));
  const [claim, setClaim] = useState<null | "valid" | "bogey">(null);
  const [celebrate, setCelebrate] = useState<Celebrate>(null);
  const [floats, setFloats] = useState<{ id: number; e: string }[]>([]);

  const called = useMemo(() => new Set(calls), [calls]);
  const latest = calls[calls.length - 1] ?? 1;
  const dividends = DIVIDENDS.filter((d) => d.enabled);

  const callNext = () => {
    const left = Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => !called.has(n));
    const next = left[Math.floor(Math.random() * left.length)];
    if (next !== undefined) setCalls((c) => [...c, next]);
  };

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(callNext, 3000);
    return () => clearInterval(t);
  });

  const effectiveMarked = autoDaub ? new Set([...marked, ...calls]) : marked;
  const toggle = (n: number) => {
    if (!called.has(n)) return;
    setMarked((m) => { const s = new Set(m); if (s.has(n)) s.delete(n); else s.add(n); return s; });
  };
  const react = (e: string) => {
    const id = Date.now() + Math.random();
    setFloats((f) => [...f, { id, e }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1400);
  };
  const current = tickets[tab] ?? tickets[0]!;

  const toggleView = (
    <div className="flex rounded-full bg-muted p-0.5 text-[11px] font-semibold">
      {(["player", "host"] as const).map((v) => (
        <button key={v} onClick={() => setView(v)} className={`rounded-full px-2.5 py-1.5 capitalize ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{v}</button>
      ))}
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar right={toggleView} />

      {/* Caller strip */}
      <div className="bg-hero text-primary-foreground">
        <div className="mx-auto flex max-w-md items-center gap-3 px-3 py-2.5">
          <Ball n={latest} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold italic text-glow">“{rhyme(latest, voice)}”</div>
            <div className="mt-1.5 flex gap-1">
              {calls.slice(-6, -1).reverse().map((n) => <Ball key={n} n={n} size="sm" />)}
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            <button onClick={() => setMuted(!muted)} aria-label={muted ? "Unmute" : "Mute"} className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/15">
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <Sheet>
              <SheetTrigger aria-label="1-90 Board" className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/15"><Grid3x3 className="h-4 w-4" /></SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-3xl">
                <SheetHeader><SheetTitle className="font-display">1–90 Board · {calls.length} called</SheetTitle></SheetHeader>
                <div className="px-4 pb-6"><Board called={called} latest={latest} /></div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pt-3 pb-2">
        {view === "player" ? (
          <>
            <div className="flex items-center gap-1.5">
              {tickets.map((t, i) => (
                <button key={t.id} onClick={() => setTab(i)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === i ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>Ticket {i + 1}</button>
              ))}
              <label className="ml-auto flex items-center gap-1.5 text-xs font-semibold">Auto-Daub <Switch checked={autoDaub} onCheckedChange={setAutoDaub} /></label>
            </div>
            <TicketCard ticket={current} marked={effectiveMarked} onToggle={toggle} />
            <p className="text-center text-[11px] text-muted-foreground">Tap a called number to stamp it</p>
          </>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <button onClick={callNext} className="glow-gold flex items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-lg font-extrabold text-accent-foreground active:scale-[.98]">
                <Sparkles className="h-5 w-5" /> Call Next Number
              </button>
              <button onClick={() => setAuto(!auto)} className={`flex flex-col items-center justify-center rounded-2xl px-3 text-[11px] font-semibold ${auto ? "bg-success text-primary-foreground" : "bg-muted"}`}>
                {auto ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />} Auto {auto ? "On" : "Off"}
              </button>
            </div>
            <div className="flex rounded-xl bg-muted p-1 text-xs font-semibold">
              {([["en", "English"], ["hi", "Hinglish"]] as const).map(([v, l]) => (
                <button key={v} onClick={() => setVoice(v)} className={`flex-1 rounded-lg py-1.5 ${voice === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>🎙️ {l}</button>
              ))}
            </div>
            <div className="rounded-2xl border border-border bg-card p-2"><Board called={called} latest={latest} /></div>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <button onClick={() => setClaim("valid")} className="rounded-xl border-2 border-success py-2">Demo: Valid claim</button>
              <button onClick={() => setClaim("bogey")} className="rounded-xl border-2 border-destructive py-2">Demo: Bogey claim</button>
            </div>
          </>
        )}
      </main>

      {/* Bottom action bar */}
      <div className="border-t border-border bg-card">
        <div className="mx-auto max-w-md space-y-2 px-3 py-2">
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {dividends.map((d) => {
              const won = d.winner;
              return (
                <button
                  key={d.id}
                  disabled={!!won}
                  onClick={() => (d.id === "mid" ? setCelebrate({ kind: "bogey", who: "You", prize: d.name }) : setCelebrate({ kind: "win", prize: d.name, amount: d.prize, winners: d.id === "e7" ? ["You", "Vikram"] : ["You"] }))}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-left ${won ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground shadow"}`}
                >
                  <div className="text-xs font-bold">{d.hindi ?? d.name}</div>
                  <div className="text-[10px] opacity-80">{won ? `✓ ${won.join(" & ")}` : `Open · ${d.prize} pts`}</div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {["🔥", "👏", "😂", "😱"].map((e) => (
              <button key={e} onClick={() => react(e)} className="h-9 w-9 shrink-0 rounded-full bg-muted text-lg active:scale-90">{e}</button>
            ))}
            {["Wait!", "Slow down!", "Bogey!"].map((c) => (
              <button key={c} onClick={() => react("💬")} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold">{c}</button>
            ))}
          </div>
          <Link to="/results" className="block text-center text-[11px] font-semibold text-muted-foreground underline">End game → Summary</Link>
        </div>
      </div>

      {floats.map((f, i) => (
        <span key={f.id} className="animate-float-up pointer-events-none fixed bottom-28 z-50 text-4xl" style={{ left: `${20 + ((i * 17) % 60)}%` }}>{f.e}</span>
      ))}

      {/* Host: incoming claim */}
      <Dialog open={claim !== null} onOpenChange={(o) => !o && setClaim(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogTitle className="font-display text-xl">🙋 Priya claims Top Line</DialogTitle>
          <TicketCard ticket={tickets[1]!} marked={called} highlight={new Set(tickets[1]!.rows[0]?.filter((n): n is number => n !== null))} compact />
          <div className={`flex items-center gap-2 rounded-xl p-3 text-sm font-semibold ${claim === "valid" ? "bg-success/15 text-success" : "animate-shake bg-destructive/15 text-destructive"}`}>
            {claim === "valid" ? <><Check className="h-5 w-5" /> Valid Win — all 5 numbers called</> : <><AlertTriangle className="h-5 w-5" /> Bogey — 2 numbers not yet called</>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setClaim(null); setCelebrate({ kind: "win", prize: "Top Line", amount: 100, winners: ["Priya"] }); }} className="rounded-xl bg-success py-2.5 font-semibold text-primary-foreground">Approve</button>
            <button onClick={() => { setClaim(null); setCelebrate({ kind: "bogey", who: "Priya", prize: "Top Line" }); }} className="rounded-xl bg-destructive py-2.5 font-semibold text-destructive-foreground">Mark Bogey</button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Celebration / bogey */}
      <Dialog open={celebrate !== null} onOpenChange={(o) => !o && setCelebrate(null)}>
        <DialogContent className="max-w-sm overflow-hidden rounded-3xl p-0">
          {celebrate?.kind === "win" && (
            <div className="bg-hero p-6 text-center text-primary-foreground">
              <div className="text-3xl">🎊 🪔 🎊</div>
              <Trophy className="mx-auto mt-2 h-16 w-16 animate-bounce text-glow" />
              <DialogTitle className="mt-2 font-display text-3xl font-extrabold">{celebrate.prize}!</DialogTitle>
              <div className="mt-1 text-glow">{celebrate.amount} points{celebrate.winners.length > 1 && ` · split ${celebrate.winners.length} ways`}</div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {celebrate.winners.map((w) => (
                  <span key={w} className="rounded-full bg-primary-foreground/15 px-4 py-1.5 font-semibold">🏆 {w}{celebrate.winners.length > 1 && ` · ${Math.round(celebrate.amount / celebrate.winners.length)}`}</span>
                ))}
              </div>
              <button onClick={() => setCelebrate(null)} className="mt-5 w-full rounded-2xl bg-accent py-3 font-bold text-accent-foreground">Badhai ho! Continue</button>
            </div>
          )}
          {celebrate?.kind === "bogey" && (
            <div className="p-6 text-center">
              <div className="animate-shake flex items-center justify-center gap-2 rounded-2xl bg-destructive py-4 font-display text-2xl font-extrabold text-destructive-foreground">
                <X className="h-7 w-7" /> BOGEY!
              </div>
              <DialogTitle className="mt-4 text-lg font-semibold">{celebrate.who} made a false claim on {celebrate.prize}</DialogTitle>
              <p className="mt-1 text-sm text-muted-foreground">Ticket locked for the next 3 calls.</p>
              <button onClick={() => setCelebrate(null)} className="mt-5 w-full rounded-2xl bg-muted py-3 font-semibold">Okay</button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
