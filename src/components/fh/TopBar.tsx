import { Link } from "@tanstack/react-router";
import { Palette } from "lucide-react";
import type { ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { THEMES, useTheme } from "@/lib/theme";
import { Logo } from "./Logo";

export function TopBar({ right }: { right?: ReactNode }) {
  const { theme, setTheme } = useTheme();
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-center gap-2 px-3 py-2">
        <Link to="/" className="flex min-w-0 items-center gap-2">
          <Logo className="h-9 w-9 shrink-0" />
          <span className="font-display text-xl font-extrabold tracking-tight text-primary">FullHouse</span>
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          {right}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Change theme"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground"
            >
              <Palette className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {THEMES.map((t) => (
                <DropdownMenuItem key={t.id} onClick={() => setTheme(t.id)} className="gap-2">
                  <span className="flex">
                    <span className="h-4 w-4 rounded-full border border-border" style={{ background: t.swatch[0] }} />
                    <span className="-ml-1.5 h-4 w-4 rounded-full border border-border" style={{ background: t.swatch[1] }} />
                  </span>
                  {t.name}
                  {theme === t.id && <span className="ml-auto text-xs text-accent">●</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
