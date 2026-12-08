import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeId = "royal" | "classic" | "neon";
export const THEMES: { id: ThemeId; name: string; swatch: [string, string] }[] = [
  { id: "royal", name: "Royal Diwali", swatch: ["#5B1326", "#E5A024"] },
  { id: "classic", name: "Classic Club", swatch: ["#0F7A55", "#FFFFFF"] },
  { id: "neon", name: "Neon Party", swatch: ["#2A0F45", "#22D3EE"] },
];

const Ctx = createContext<{ theme: ThemeId; setTheme: (t: ThemeId) => void }>({
  theme: "royal",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeId>("royal");
  useEffect(() => {
    const saved = localStorage.getItem("fh-theme");
    if (saved === "royal" || saved === "classic" || saved === "neon") setTheme(saved);
  }, []);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
    localStorage.setItem("fh-theme", theme);
  }, [theme]);
  return <Ctx.Provider value={{ theme, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
