import { HelpCircle } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function HowToPlayModal({
  variant = "pill",
}: {
  variant?: "pill" | "hero";
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={
            variant === "hero"
              ? "inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary-foreground/25"
              : "inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-xs transition hover:bg-muted"
          }
        >
          <HelpCircle className="h-3.5 w-3.5" />
          How to Play
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogTitle className="font-display text-xl font-extrabold">
          How to Play FullHouse
        </DialogTitle>
        <div className="space-y-3 text-sm text-foreground">
          <div className="rounded-2xl border border-border bg-muted/40 p-3">
            <div className="font-semibold">1. Host-Led &amp; Auto-Caller Modes</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Play 100% online with friends. Choose <strong>Host-Led Live</strong> (host draws
              each number manually) or <strong>Auto-Caller</strong> (calls every 3–15 seconds and
              pauses 5 seconds after each valid win).
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 p-3">
            <div className="font-semibold">2. Compulsory Manual Marking</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              There is no auto-daub. Tap numbers on your ticket manually just like a pen on paper.
              Marking an uncalled number by mistake triggers a Bogey if you claim with it.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 p-3">
            <div className="font-semibold">3. On-the-Current-Number Rule</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              You must claim a prize on the exact completing number before the next number is
              called. Late marking of an earlier missed number is allowed, but late claims after an
              unrelated next call are rejected.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 p-3">
            <div className="font-semibold">4. Bogey Penalties &amp; Tie Rules</div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              False claims trigger the room&apos;s Bogey penalty (<strong>Gentle</strong> warning,{" "}
              <strong>Standard</strong> 3-call lock, or <strong>Strict</strong> prize
              disqualification). Same-number ties either <strong>Split Prize</strong> evenly or
              award <strong>Fastest Finger</strong>.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-1 w-full rounded-2xl bg-primary py-3 text-sm font-semibold text-primary-foreground"
        >
          Got it, let&apos;s play!
        </button>
      </DialogContent>
    </Dialog>
  );
}
