import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { RotateCcw, Home } from "lucide-react";
import { TopBar } from "@/components/fh/TopBar";
import { ensureSignedIn } from "@/lib/firebase";
import { DEFAULT_DIVIDENDS } from "@/lib/housie";
import {
  loadPersistedSession,
  orderedRoomDividends,
  subscribeRoom,
  type RoomSnapshot,
} from "@/lib/roomService";

export const Route = createFileRoute("/results")({
  validateSearch: (search: Record<string, unknown>): { room?: string } => {
    const raw = search["room"];
    return typeof raw === "string" && raw.trim().length > 0 ? { room: raw.trim() } : {};
  },
  head: () => ({
    meta: [
      { title: "Game Summary — FullHouse" },
      { name: "description", content: "Who won every dividend in this FullHouse Housie game." },
      { property: "og:title", content: "Game Summary — FullHouse" },
      { property: "og:description", content: "Housie results and podium." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Results,
});

function Results() {
  const { room: searchRoom } = Route.useSearch();
  const [roomCode, setRoomCode] = useState("");
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);

  useEffect(() => {
    const persisted = loadPersistedSession();
    const resolvedCode = searchRoom ?? persisted?.roomCode ?? "";
    if (!resolvedCode) return;
    setRoomCode(resolvedCode);

    let active = true;
    let unsub: (() => void) | undefined;

    void ensureSignedIn().then(() => {
      if (!active) return;
      unsub = subscribeRoom(resolvedCode, setSnapshot);
    });

    return () => {
      active = false;
      unsub?.();
    };
  }, [searchRoom]);

  const calledCount = snapshot?.gameState.calledNumbers.length ?? 0;
  const rows = (snapshot ? orderedRoomDividends(snapshot.meta) : DEFAULT_DIVIDENDS).filter(
    (d) => d.enabled,
  );
  const winnersByDiv = snapshot?.gameState.dividendWinners ?? {};

  const totals = new Map<string, { name: string; avatar: string; points: number }>();
  rows.forEach((d) => {
    const rec = winnersByDiv[d.id];
    const winners = rec?.winners ?? [];
    winners.forEach((w) => {
      const existing = totals.get(w.playerId) ?? { name: w.name, avatar: w.avatar, points: 0 };
      existing.points += w.amount;
      totals.set(w.playerId, existing);
    });
  });

  const ranked = [...totals.values()].sort((a, b) => b.points - a.points);
  const podium = [ranked[1], ranked[0], ranked[2]];

  return (
    <div className="min-h-screen pb-10">
      <TopBar />
      <main className="mx-auto max-w-md space-y-4 px-4 pt-4">
        <section className="bg-hero rounded-3xl px-4 pb-0 pt-6 text-center text-primary-foreground shadow-xl">
          <h1 className="font-display text-3xl font-extrabold">Full House! 🎉</h1>
          <p className="text-sm opacity-80">
            Room {roomCode || "------"} · {calledCount} numbers called
          </p>
          {ranked.length > 0 ? (
            <div className="mt-6 grid grid-cols-3 items-end gap-2">
              {podium.map((p, i) =>
                p ? (
                  <div key={`${p.name}-${i}`} className="flex flex-col items-center">
                    <span className="text-4xl">{p.avatar}</span>
                    <span className="mt-1 text-sm font-semibold">{p.name}</span>
                    <span className="text-xs text-glow">{Math.round(p.points)} pts</span>
                    <div
                      className={`mt-2 flex w-full items-start justify-center rounded-t-2xl bg-ball pt-2 font-display text-2xl font-extrabold text-ink ${
                        i === 1 ? "h-28" : i === 0 ? "h-20" : "h-14"
                      }`}
                    >
                      {i === 1 ? 1 : i === 0 ? 2 : 3}
                    </div>
                  </div>
                ) : (
                  <div key={i} />
                ),
              )}
            </div>
          ) : (
            <p className="pb-6 pt-4 text-sm opacity-80">No dividends claimed yet in this round.</p>
          )}
        </section>

        <section className="rounded-3xl border border-border bg-card p-4">
          <h2 className="font-display text-lg font-bold">Dividends</h2>
          <ul className="mt-2 divide-y divide-border">
            {rows.map((d) => {
              const w = winnersByDiv[d.id]?.winners ?? [];
              return (
                <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{d.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {d.prize} pts{w.length > 1 && " · split"}
                    </div>
                  </div>
                  <div className="text-right text-sm font-medium">
                    {w.length ? (
                      w.map((x) => `${x.avatar} ${x.name}`).join(", ")
                    ) : (
                      <span className="text-muted-foreground">Unclaimed</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {roomCode && (
          <Link
            to="/lobby"
            search={{ room: roomCode }}
            className="glow-gold flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-lg font-extrabold text-accent-foreground"
          >
            <RotateCcw className="h-5 w-5" /> Play Again in Same Room
          </Link>
        )}
        <Link
          to="/"
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border py-3 text-sm font-semibold"
        >
          <Home className="h-4 w-4" /> Back to Home
        </Link>
      </main>
    </div>
  );
}
