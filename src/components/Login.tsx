import React, { useState } from "react";
import { Globe, User, Lock, Eye, EyeOff, AlertCircle, Loader2, ShieldCheck } from "lucide-react";

interface LoginProps {
  onLoginSuccess: () => void;
  districtName?: string;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
}

export default function Login({
  onLoginSuccess,
  districtName = "Pithoragarh",
}: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const VALID_USERNAME = import.meta.env.VITE_GEOPORTAL_USERNAME;
  const VALID_PASSWORD = import.meta.env.VITE_GEOPORTAL_PASSWORD;
  const isAuthConfigured = Boolean(VALID_USERNAME && VALID_PASSWORD);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    setTimeout(() => {
      if (
        !isAuthConfigured ||
        (username.trim() === VALID_USERNAME &&
          password.trim() === VALID_PASSWORD)
      ) {
        setIsLoading(false);
        onLoginSuccess();
      } else {
        setIsLoading(false);
        setError("Invalid username or password. Please try again.");
      }
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-transparent">
      <div className="w-full max-w-[420px] win2k-window p-[3px] select-none shadow-[4px_4px_14px_rgba(0,0,0,0.5)]">
        {/* Windows 2000 Title Bar */}
        <div className="gis-titlebar h-[22px] px-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] font-bold truncate">
              Log On to District {districtName} GIS
            </span>
          </div>
          <span className="text-[10px] font-mono opacity-90">062</span>
        </div>

        {/* Classic Win2000 Navy Logon Banner */}
        <div className="win2k-start-banner px-4 py-3 flex items-center justify-between border-b border-[var(--gis-shadow-dark)]">
          <div>
            <div className="text-[18px] font-bold tracking-tight leading-none text-white">
              District GIS <span className="font-normal text-[#a6caf0]">Census 2011</span>
            </div>
            <div className="text-[10px] text-[#d6e4f7] mt-1">
              Professional Planning &amp; Administration Console
            </div>
          </div>
          <div className="w-10 h-10 bg-white/10 border border-white/25 flex items-center justify-center shrink-0">
            <Globe className="w-6 h-6 text-[#a6caf0]" strokeWidth={1.6} />
          </div>
        </div>

        {/* Dialog Body */}
        <div className="p-4 bg-[var(--gis-chrome)] text-[var(--gis-ink)]">
          <p className="text-[11px] text-[var(--gis-ink-muted)] mb-3 leading-snug">
            {isAuthConfigured
              ? "Enter your authorized username and password to open the district spatial workspace."
              : "Preview mode is active. Click OK to open the District Pithoragarh GIS desktop."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-[84px_1fr] items-center gap-2">
              <label className="text-[11px] text-[var(--gis-ink)] flex items-center gap-1">
                <User className="w-3 h-3 text-[var(--gis-ink-muted)]" />
                User name:
              </label>
              <input
                type="text"
                required={isAuthConfigured}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={isAuthConfigured ? "Enter username" : "Optional in preview mode"}
                className="w-full gis-sunken text-[11px] px-2 py-1 text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-[84px_1fr] items-center gap-2">
              <label className="text-[11px] text-[var(--gis-ink)] flex items-center gap-1">
                <Lock className="w-3 h-3 text-[var(--gis-ink-muted)]" />
                Password:
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? "text" : "password"}
                  required={isAuthConfigured}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={isAuthConfigured ? "Enter password" : "Optional in preview mode"}
                  className="w-full gis-sunken text-[11px] pl-2 pr-7 py-1 text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="gis-btn absolute right-[2px] w-5 h-[19px] flex items-center justify-center"
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-[84px_1fr] items-center gap-2">
              <span className="text-[11px] text-[var(--gis-ink)]">Log on to:</span>
              <div className="gis-sunken px-2 py-1 text-[11px] bg-[var(--gis-chrome-light)] text-[var(--gis-ink)] truncate">
                PITHORAGARH (State 05 · District 062)
              </div>
            </div>

            {error && (
              <div className="win2k-tooltip p-2 flex items-center gap-2 text-[11px] font-bold text-[#a40000]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="gis-divider-h mt-2" />

            <div className="pt-1 flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={isLoading}
                className="gis-btn min-w-[88px] px-4 py-1 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap outline-1 outline-black -outline-offset-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Opening...</span>
                  </>
                ) : (
                  <span>OK</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername("");
                  setPassword("");
                  setError(null);
                }}
                className="gis-btn min-w-[76px] px-3 py-1 text-[11px] whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
