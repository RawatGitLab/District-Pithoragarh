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
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]">
      <div className="w-full max-w-[400px] gis-panel p-[2px] shadow-xl select-none">
        {/* Classic Blue Title Bar */}
        <div className="gis-titlebar px-2.5 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[12px] font-bold truncate">
              District {districtName} GIS — Sign In
            </span>
          </div>
          <span className="text-[10px] font-mono bg-white/15 px-1.5 py-[1px] border border-white/25">
            Geo Server
          </span>
        </div>

        {/* Dialog Body */}
        <div className="p-5 bg-[var(--gis-chrome)] text-[var(--gis-ink)]">
          <div className="flex items-start gap-3 pb-4 gis-divider-h border-t-0">
            <div className="w-11 h-11 gis-sunken flex items-center justify-center shrink-0">
              <Globe className="w-6 h-6 text-[var(--gis-link)]" strokeWidth={1.8} />
            </div>
            <div>
              <h1 className="text-[14px] font-bold leading-tight text-[var(--gis-ink)]">
                Geo Spatial Server Access
              </h1>
              <p className="text-[11px] text-[var(--gis-ink-muted)] mt-1 leading-snug">
                {isAuthConfigured
                  ? "Enter authorized credentials to access the district planning workspace."
                  : "Preview mode is active. Click Explore Geoportal to open the workspace."}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[var(--gis-ink)] mb-1">
                Username
              </label>
              <div className="relative flex items-center">
                <User className="w-3.5 h-3.5 text-[var(--gis-ink-muted)] absolute left-2 pointer-events-none" />
                <input
                  type="text"
                  required={isAuthConfigured}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={isAuthConfigured ? "Enter username" : "Optional in preview mode"}
                  className="w-full gis-sunken text-[12px] pl-7 pr-2.5 py-1.5 text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--gis-ink)] mb-1">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-3.5 h-3.5 text-[var(--gis-ink-muted)] absolute left-2 pointer-events-none" />
                <input
                  type={showPassword ? "text" : "password"}
                  required={isAuthConfigured}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={isAuthConfigured ? "Enter password" : "Optional in preview mode"}
                  className="w-full gis-sunken text-[12px] pl-7 pr-8 py-1.5 text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="gis-btn absolute right-1 w-6 h-5 flex items-center justify-center"
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="gis-sunken p-2 flex items-center gap-2 text-[11px] font-bold text-[var(--gis-status-err)]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-3 flex items-center justify-between border-t border-[var(--gis-shadow)]">
              <span className="text-[10px] font-mono tabular-nums text-[var(--gis-ink-muted)]">
                Code: 062 · Uttarakhand (05)
              </span>
              <button
                type="submit"
                disabled={isLoading}
                className="gis-btn px-4 py-1.5 text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Opening...</span>
                  </>
                ) : (
                  <span>Explore Geoportal</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
