import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, MessageCircle, Play, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { TopBar } from "@/components/fh/TopBar";
import { Logo } from "@/components/fh/Logo";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { DIVIDENDS, PLAYERS, ROOM_CODE } from "@/lib/housie";

export const Route = createFileRoute("/lobby")({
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

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="grid gap-1 rounded-xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${value === v ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function Lobby() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"host" | "auto">("auto");
  const [voice, setVoice] = useState<"en" | "hi">("hi");
  const [speed, setSpeed] = useState(6);
  const [tickets, setTickets] = useState(2);
  const [divs, setDivs] = useState(DIVIDENDS.map((d) => ({ ...d, prize: String(d.prize) })));
  const [threshold, setThreshold] = useState("15");
  const [bogey, setBogey] = useState<"gentle" | "standard" | "strict">("standard");
  const [tie, setTie] = useState<"split" | "fastest">("split");
  const active = divs.filter((d) => d.enabled).length;

  return (
    <div className="min-h-screen pb-28">
      <TopBar />
      <main className="mx-auto max-w-md space-y-4 px-4 pt-4">
        <section className="bg-hero rounded-3xl p-5 text-center text-primary-foreground shadow-xl">
          <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest opacity-80">
            <Logo className="h-6 w-6" /> Room Code
          </div>
          <div className="mt-2 flex justify-center gap-1.5">
            {ROOM_CODE.split("").map((d, i) => (
              <span key={i} className="flex h-14 w-11 items-center justify-center rounded-xl bg-paper font-display text-3xl font-extrabold text-ink shadow-inner">{d}</span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button onClick={() => { navigator.clipboard?.writeText(ROOM_CODE); toast.success("Room code copied!"); }} className="flex items-center justify-center gap-2 rounded-xl bg-primary-foreground/15 py-2.5 text-sm font-semibold">
              <Copy className="h-4 w-4" /> Copy Code
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Join my FullHouse Housie room! Code: ${ROOM_CODE}`)}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-xl bg-success py-2.5 text-sm font-semibold text-primary-foreground">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Players</h2>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-success">
              <span className="h-2 w-2 animate-pulse rounded-full bg-success" /> {PLAYERS.length} live
            </span>
          </div>
          <ul className="mt-2 divide-y divide-border">
            {PLAYERS.map((p) => (
              <li key={p.name} className="flex items-center gap-3 py-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-xl">{p.avatar}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{p.name}{p.host && <span className="ml-2 rounded-full bg-accent/25 px-2 py-0.5 text-[10px] font-bold text-foreground">HOST</span>}</span>
                <span className="shrink-0 text-xs text-muted-foreground">🎟️ {p.tickets}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-border bg-card px-4">
          <div className="flex items-center gap-2 pt-4 font-display text-lg font-bold"><Settings2 className="h-5 w-5 text-accent" /> Host Settings</div>
          <Accordion type="single" collapsible defaultValue="game">
            <AccordionItem value="game">
              <AccordionTrigger>Game & Caller</AccordionTrigger>
              <AccordionContent className="space-y-4">
                <div><div className="mb-1.5 text-xs font-semibold text-muted-foreground">Game Mode</div>
                  <Seg value={mode} onChange={setMode} options={[["host", "Host-Led Live"], ["auto", "Auto-Caller"]]} /></div>
                <div><div className="mb-1.5 text-xs font-semibold text-muted-foreground">Caller Voice</div>
                  <Seg value={voice} onChange={setVoice} options={[["en", "Classic Club English"], ["hi", "Hinglish Masala"]]} /></div>
                <div className={mode === "auto" ? "" : "opacity-50"}>
                  <div className="mb-2 flex justify-between text-xs font-semibold text-muted-foreground"><span>Call Speed</span><span className="text-foreground">{speed}s</span></div>
                  <Slider min={3} max={15} step={1} value={[speed]} onValueChange={(v) => setSpeed(v[0] ?? 6)} disabled={mode !== "auto"} />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                    <span>Tickets per Player</span>
                    {tickets === 6 && <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-foreground">FULL SHEET</span>}
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button key={n} onClick={() => setTickets(n)} className={`rounded-xl py-2 font-display font-bold ${tickets === n ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{n}</button>
                    ))}
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="divs">
              <AccordionTrigger>Dividends <span className="ml-auto mr-2 text-xs text-muted-foreground">{active} of 18 on</span></AccordionTrigger>
              <AccordionContent>
                <ul className="space-y-1.5">
                  {divs.map((d, i) => (
                    <li key={d.id} className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl px-2 py-1.5 ${d.enabled ? "bg-accent/10" : ""}`}>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{d.name}{d.hindi && <span className="text-muted-foreground"> · {d.hindi}</span>}</div>
                        {d.id === "unlucky" && d.enabled && (
                          <label className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">No hit by call
                            <Input value={threshold} onChange={(e) => setThreshold(e.target.value)} className="h-6 w-12 px-1 text-xs" />
                          </label>
                        )}
                      </div>
                      <Input aria-label={`${d.name} prize`} value={d.prize} onChange={(e) => setDivs(divs.map((x, j) => (j === i ? { ...x, prize: e.target.value } : x)))} className="h-8 w-16 text-right text-xs" />
                      <Switch checked={d.enabled} onCheckedChange={(v) => setDivs(divs.map((x, j) => (j === i ? { ...x, enabled: v } : x)))} aria-label={d.name} />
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
                    <button key={v} onClick={() => setBogey(v)} className={`flex w-full items-center justify-between rounded-xl border-2 px-3 py-2 text-left ${bogey === v ? "border-destructive bg-destructive/10" : "border-border"}`}>
                      <span className="text-sm font-semibold">{t}</span><span className="text-xs text-muted-foreground">{s}</span>
                    </button>
                  ))}
                </div>
                <div><div className="mb-1.5 text-xs font-semibold text-muted-foreground">Same-Number Tie</div>
                  <Seg value={tie} onChange={setTie} options={[["split", "Split Prize"], ["fastest", "Fastest Finger Wins"]]} /></div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-linear-to-t from-background via-background to-transparent px-4 pb-4 pt-6">
        <button onClick={() => navigate({ to: "/game" })} className="glow-gold mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-accent py-4 font-display text-xl font-extrabold text-accent-foreground active:scale-[.98]">
          <Play className="h-5 w-5 fill-current" /> Start Game
        </button>
      </div>
    </div>
  );
}
