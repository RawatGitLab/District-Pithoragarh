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
      className="win2k-tool-btn h-[24px] px-1.5 flex items-center gap-1 text-[11px] shrink-0 whitespace-nowrap"
      title={theme === "dark" ? "Switch to Classic Light Theme" : "Switch to Dark Theme"}
      aria-label="Toggle Theme"
    >
      {theme === "dark" ? (
        <Sun className="w-3.5 h-3.5 text-amber-400" strokeWidth={2} />
      ) : (
        <Moon className="w-3.5 h-3.5 text-[#0a246a]" strokeWidth={2} />
      )}
    </button>
  );
}
