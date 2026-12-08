import { createFileRoute, Link } from "@tanstack/react-router";
import { RotateCcw, Home } from "lucide-react";
import { TopBar } from "@/components/fh/TopBar";
import { DIVIDENDS, PLAYERS } from "@/lib/housie";

export const Route = createFileRoute("/results")({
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

const RESULTS: Record<string, string[]> = {
  e5: ["Priya"], e7: ["Nehal", "Vikram"], top: ["Rohan", "Anjali"], mid: ["Dadi Ji"], bot: ["Anjali"],
  corners: ["Vikram"], star: ["Priya"], unlucky: ["Rohan"], fh1: ["Dadi Ji"], fh2: ["Nehal"],
};

function Results() {
  const rows = DIVIDENDS.filter((d) => d.enabled);
  const totals = new Map<string, number>();
  rows.forEach((d) => (RESULTS[d.id] ?? []).forEach((w, _, arr) => totals.set(w, (totals.get(w) ?? 0) + d.prize / arr.length)));
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const podium = [ranked[1], ranked[0], ranked[2]];
  const avatar = (n: string) => PLAYERS.find((p) => p.name === n)?.avatar ?? "🙂";

  return (
    <div className="min-h-screen pb-10">
      <TopBar />
      <main className="mx-auto max-w-md space-y-4 px-4 pt-4">
        <section className="bg-hero rounded-3xl px-4 pb-0 pt-6 text-center text-primary-foreground shadow-xl">
          <h1 className="font-display text-3xl font-extrabold">Full House! 🎉</h1>
          <p className="text-sm opacity-80">Room 472918 · 74 numbers called</p>
          <div className="mt-6 grid grid-cols-3 items-end gap-2">
            {podium.map((p, i) => p && (
              <div key={p[0]} className="flex flex-col items-center">
                <span className="text-4xl">{avatar(p[0])}</span>
                <span className="mt-1 text-sm font-semibold">{p[0]}</span>
                <span className="text-xs text-glow">{Math.round(p[1])} pts</span>
                <div className={`mt-2 flex w-full items-start justify-center rounded-t-2xl bg-ball pt-2 font-display text-2xl font-extrabold text-ink ${i === 1 ? "h-28" : i === 0 ? "h-20" : "h-14"}`}>
                  {i === 1 ? 1 : i === 0 ? 2 : 3}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-4">
          <h2 className="font-display text-lg font-bold">Dividends</h2>
          <ul className="mt-2 divide-y divide-border">
            {rows.map((d) => {
              const w = RESULTS[d.id] ?? [];
              return (
                <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{d.name}</div>
                    <div className="text-xs text-muted-foreground">{d.prize} pts{w.length > 1 && " · split"}</div>
                  </div>
                  <div className="text-right text-sm font-medium">{w.length ? w.map((n) => `${avatar(n)} ${n}`).join(", ") : <span className="text-muted-foreground">Unclaimed</span>}</div>
                </li>
              );
            })}
          </ul>
        </section>

        <Link to="/lobby" className="glow-gold flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-lg font-extrabold text-accent-foreground">
          <RotateCcw className="h-5 w-5" /> Play Again in Same Room
        </Link>
        <Link to="/" className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border py-3 text-sm font-semibold"><Home className="h-4 w-4" /> Back to Home</Link>
      </main>
    </div>
  );
}
