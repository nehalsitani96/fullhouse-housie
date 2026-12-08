import type { Ticket } from "@/lib/housie";

export function TicketCard({
  ticket,
  marked,
  onToggle,
  highlight,
  compact,
}: {
  ticket: Ticket;
  marked: Set<number>;
  onToggle?: (n: number) => void;
  highlight?: Set<number>;
  compact?: boolean;
}) {
  return (
    <div className="paper-texture rounded-xl border-2 border-ink/80 p-1.5 shadow-lg">
      <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-widest text-ink/70">
        <span>FullHouse · Ticket #{ticket.id}</span>
        <span>★ Housie ★</span>
      </div>
      <div className="grid grid-cols-9 gap-[3px]">
        {ticket.rows.flatMap((row, ri) =>
          row.map((n, ci) => {
            if (n === null)
              return <div key={`${ri}-${ci}`} className="aspect-square rounded-[4px] bg-ink/5" />;
            const isMarked = marked.has(n);
            const hl = highlight?.has(n);
            return (
              <button
                key={`${ri}-${ci}`}
                type="button"
                disabled={!onToggle}
                onClick={() => onToggle?.(n)}
                className={`relative flex aspect-square items-center justify-center rounded-[4px] border border-ink/25 bg-paper font-display font-bold text-ink ${compact ? "text-xs" : "text-base sm:text-lg"} ${hl ? "ring-2 ring-success" : ""}`}
              >
                <span className={`relative z-20 ${isMarked ? "text-primary-foreground" : ""}`}>{n}</span>
                {isMarked && (
                  <span className="animate-daub absolute inset-[8%] rounded-full z-10 border-[3px] border-stamp-ring bg-stamp shadow-md" />
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
