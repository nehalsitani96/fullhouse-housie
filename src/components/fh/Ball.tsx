export function Ball({ n, size = "lg" }: { n: number; size?: "lg" | "sm" }) {
  const cls = size === "lg" ? "h-16 w-16 text-3xl" : "h-8 w-8 text-sm";
  return (
    <div
      key={n}
      className={`bg-ball ${cls} ${size === "lg" ? "animate-ball-in glow-gold" : ""} flex shrink-0 items-center justify-center rounded-full border-2 border-glow font-display font-extrabold text-ink`}
    >
      <span className="flex h-[78%] w-[78%] items-center justify-center rounded-full border border-ink/20">{n}</span>
    </div>
  );
}
