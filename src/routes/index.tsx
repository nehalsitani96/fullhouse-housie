import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Bot, Crown, LogIn, Mic, Sparkles, Users } from "lucide-react";
import { TopBar } from "@/components/fh/TopBar";
import { Logo } from "@/components/fh/Logo";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { AVATARS } from "@/lib/housie";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FullHouse — Traditional Indian Housie, Live with Friends" },
      { name: "description", content: "Create or join an online Housie (Tambola) room and play live with friends." },
      { property: "og:title", content: "FullHouse — Online Housie" },
      { property: "og:description", content: "Traditional Indian Housie, live with friends." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"host" | "auto">("host");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("🦚");

  return (
    <div className="min-h-screen">
      <TopBar />
      <main className="mx-auto max-w-md space-y-5 px-4 pb-10 pt-4">
        <section className="bg-hero relative overflow-hidden rounded-3xl px-5 pb-6 pt-7 text-center text-primary-foreground shadow-xl">
          <div className="pointer-events-none absolute -right-6 -top-6 text-7xl opacity-20">🪔</div>
          <div className="pointer-events-none absolute -bottom-4 -left-4 text-6xl opacity-20">🎊</div>
          <Logo className="mx-auto h-20 w-20 ring-4 ring-glow/60" />
          <h1 className="mt-3 font-display text-4xl font-extrabold">FullHouse</h1>
          <p className="mt-1 text-sm opacity-90">Traditional Indian Housie, Live with Friends</p>
          <div className="mt-4 flex justify-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-glow/20 px-3 py-1">🎯 18 dividends</span>
            <span className="rounded-full bg-glow/20 px-3 py-1">🗣️ Hinglish caller</span>
            <span className="rounded-full bg-glow/20 px-3 py-1">🌐 Online</span>
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-accent" />
            <h2 className="font-display text-xl font-bold">Create a Room</h2>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {([
              ["host", "Host-Led Live Room", "You call every number", Mic],
              ["auto", "Auto-Caller Room", "We call, you relax", Bot],
            ] as const).map(([id, title, sub, Icon]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`rounded-2xl border-2 p-3 text-left transition ${mode === id ? "border-accent bg-accent/15" : "border-border bg-background"}`}
              >
                <Icon className="h-5 w-5 text-primary" />
                <div className="mt-2 text-sm font-semibold leading-tight">{title}</div>
                <div className="text-xs text-muted-foreground">{sub}</div>
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate({ to: "/lobby" })}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 font-semibold text-primary-foreground shadow-md active:scale-[.98]"
          >
            <Sparkles className="h-4 w-4" /> Create Room
          </button>
        </section>

        <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" />
            <h2 className="font-display text-xl font-bold">Join a Room</h2>
          </div>
          <label className="mt-3 block text-xs font-semibold text-muted-foreground">Room Code</label>
          <div className="mt-1.5 flex justify-center">
            <InputOTP maxLength={6} value={code} onChange={setCode} inputMode="numeric">
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} className="h-12 w-11 font-display text-xl" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <label htmlFor="pname" className="mt-4 block text-xs font-semibold text-muted-foreground">Player Name</label>
          <Input id="pname" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya" className="mt-1.5 h-11 rounded-xl" />
          <div className="mt-4 text-xs font-semibold text-muted-foreground">Pick your avatar</div>
          <div className="mt-1.5 grid grid-cols-6 gap-2">
            {AVATARS.map((a) => (
              <button
                key={a}
                onClick={() => setAvatar(a)}
                aria-label={`Avatar ${a}`}
                className={`flex aspect-square items-center justify-center rounded-xl text-2xl transition ${avatar === a ? "scale-110 bg-accent/30 ring-2 ring-accent" : "bg-muted"}`}
              >
                {a}
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate({ to: "/lobby" })}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 font-semibold text-accent-foreground shadow-md active:scale-[.98]"
          >
            <LogIn className="h-4 w-4" /> Join Room
          </button>
        </section>
      </main>
    </div>
  );
}
