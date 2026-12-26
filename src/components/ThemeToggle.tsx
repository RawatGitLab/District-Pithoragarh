import { Sun, Moon } from "lucide-react";

interface ThemeToggleProps {
  theme: "light" | "dark";
  onToggle: () => void;
}

export default function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="gis-btn h-[26px] w-[28px] flex items-center justify-center shrink-0"
      title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label="Toggle Theme"
    >
      {theme === "dark" ? (
        <Sun className="w-3.5 h-3.5 text-amber-400" strokeWidth={2} />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[var(--gis-ink)]" strokeWidth={2} />
      )}
    </button>
  );
}
