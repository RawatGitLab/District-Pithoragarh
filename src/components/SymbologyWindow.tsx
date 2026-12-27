import React, { useEffect, useRef, useState } from "react";
import { Palette, X, RotateCcw } from "lucide-react";
import { LayerConfig } from "../types";

interface SymbologyWindowProps {
  layer: LayerConfig;
  defaultStyle?: Partial<LayerConfig>;
  onApply: (id: string, updates: Partial<LayerConfig>, isReset?: boolean) => void;
  onClose: () => void;
}

const QUICK_COLORS = [
  "#000000",
  "#ffffff",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#16a34a",
  "#0284c7",
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#475569",
  "#78350f",
];

const DASH_PRESETS = [
  { label: "Solid", value: "" },
  { label: "Dashed", value: "8 5" },
  { label: "Dotted", value: "2 4" },
  { label: "Dash-Dot", value: "9 4 2 4" },
];

function toHexColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const hslMatch = trimmed.match(/^hsl\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*\)$/i);
  if (hslMatch) {
    const h = ((parseFloat(hslMatch[1]) % 360) + 360) % 360;
    const s = parseFloat(hslMatch[2]) / 100;
    const l = parseFloat(hslMatch[3]) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const hex = (n: number) =>
      Math.round((n + m) * 255)
        .toString(16)
        .padStart(2, "0");
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  }
  return fallback;
}

export default function SymbologyWindow({
  layer,
  defaultStyle,
  onApply,
  onClose,
}: SymbologyWindowProps) {
  const [draft, setDraft] = useState<LayerConfig>(layer);
  const [isResetPending, setIsResetPending] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  // Sync draft when switching to a different layer
  useEffect(() => {
    setDraft(layer);
    setIsResetPending(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.id]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const maxX = Math.max(0, window.innerWidth - 310);
      const maxY = Math.max(0, window.innerHeight - 80);
      setPosition({
        x: Math.min(Math.max(0, dragRef.current.origX + dx), maxX),
        y: Math.min(Math.max(0, dragRef.current.origY + dy), maxY),
      });
    };

    const handleMouseUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  const handleTitleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = windowRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  const updateDraft = (updates: Partial<LayerConfig>) => {
    setIsResetPending(false);
    setDraft((prev) => ({ ...prev, ...updates }));
  };

  const handleResetDraft = () => {
    if (!defaultStyle) return;
    setDraft((prev) => ({ ...prev, ...defaultStyle }));
    setIsResetPending(true);
  };

  const handleOk = () => {
    onApply(
      layer.id,
      {
        color: draft.color,
        fillColor: draft.fillColor,
        opacity: draft.opacity,
        fillOpacity: draft.fillOpacity,
        weight: draft.weight,
        radius: draft.radius,
        strokeColor: draft.strokeColor,
        dashArray: draft.dashArray,
      },
      isResetPending
    );
    onClose();
  };

  const isPoint = draft.type === "point";
  const isLine = draft.type === "linestring";
  const isPolygon = draft.type === "polygon";

  const mainColorHex = toHexColor(draft.color, "#000000");
  const strokeColorHex = toHexColor(draft.strokeColor, "#ffffff");
  const fillColorHex = toHexColor(
    draft.fillColor === "transparent" ? draft.color : draft.fillColor,
    mainColorHex
  );
  const pointRadius = draft.radius ?? (draft.name.toLowerCase().includes("village") ? 4.5 : 6);
  const dashArray = draft.dashArray ?? "";
  const typeLabel = isPoint ? "Point" : isLine ? "Line" : isPolygon ? "Polygon" : "Feature";

  const positionStyle: React.CSSProperties = position
    ? { left: `${position.x}px`, top: `${position.y}px` }
    : { left: "272px", top: "96px" };

  return (
    <div
      ref={windowRef}
      style={positionStyle}
      className="fixed w-[308px] max-w-[calc(100vw-24px)] win2k-window p-[3px] z-[3500] select-none shadow-[4px_4px_14px_rgba(0,0,0,0.45)]"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Classic Win2000 Draggable Title Bar */}
      <div
        onMouseDown={handleTitleMouseDown}
        className="gis-titlebar h-[22px] pl-1.5 pr-[2px] flex items-center justify-between gap-2 cursor-move"
      >
        <span className="text-[11px] font-bold flex items-center gap-1.5 min-w-0 truncate">
          <Palette className="w-3.5 h-3.5 text-[#a6caf0] shrink-0" />
          <span className="truncate">Symbology</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="gis-btn w-[16px] h-[14px] flex items-center justify-center shrink-0"
          title="Close Symbology"
        >
          <X className="w-2.5 h-2.5" strokeWidth={3} />
        </button>
      </div>

      <div className="bg-[var(--gis-chrome)] p-2.5 space-y-2.5 text-[11px] text-[var(--gis-ink)]">
        {/* Layer Header & Live Geometry Preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold truncate" title={draft.name}>
              {draft.name}
            </span>
            <span className="win2k-tray px-1.5 py-[1px] text-[10px] font-mono shrink-0">
              {typeLabel} · {draft.itemCount}
            </span>
          </div>

          <div
            className="gis-sunken h-[58px] flex items-center justify-center relative overflow-hidden"
            style={{
              backgroundColor:
                mainColorHex === "#ffffff" && (!isPoint || strokeColorHex === "#ffffff")
                  ? "#4b5563"
                  : "var(--gis-well)",
            }}
          >
            <svg width="240" height="48" viewBox="0 0 240 48" aria-label="Symbol preview">
              {isPoint && (
                <>
                  <circle
                    cx="70"
                    cy="24"
                    r={Math.min(pointRadius, 18)}
                    fill={mainColorHex}
                    fillOpacity={draft.opacity}
                    stroke={strokeColorHex}
                    strokeWidth={draft.weight}
                  />
                  <circle
                    cx="120"
                    cy="24"
                    r={Math.min(pointRadius, 18)}
                    fill={mainColorHex}
                    fillOpacity={draft.opacity}
                    stroke={strokeColorHex}
                    strokeWidth={draft.weight}
                  />
                  <circle
                    cx="170"
                    cy="24"
                    r={Math.min(pointRadius, 18)}
                    fill={mainColorHex}
                    fillOpacity={draft.opacity}
                    stroke={strokeColorHex}
                    strokeWidth={draft.weight}
                  />
                </>
              )}
              {isLine && (
                <path
                  d="M 24 34 L 78 14 L 146 32 L 216 14"
                  fill="none"
                  stroke={mainColorHex}
                  strokeWidth={draft.weight}
                  strokeOpacity={draft.opacity}
                  strokeDasharray={dashArray || undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {(isPolygon || (!isPoint && !isLine)) && (
                <polygon
                  points="52,38 78,10 158,12 188,36 122,42"
                  fill={draft.fillOpacity > 0 ? fillColorHex : "transparent"}
                  fillOpacity={draft.fillOpacity}
                  stroke={mainColorHex}
                  strokeWidth={draft.weight}
                  strokeOpacity={draft.opacity}
                  strokeDasharray={dashArray || undefined}
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </div>
        </div>

        {/* Color Section */}
        <fieldset className="border border-[var(--gis-shadow)] shadow-[inset_1px_1px_0_var(--gis-highlight)] p-2 space-y-2">
          <legend className="px-1 text-[10px] font-bold">
            {isPoint ? "Marker Color" : isLine ? "Line Color" : "Boundary Color"}
          </legend>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={mainColorHex}
                onChange={(e) =>
                  updateDraft(
                    isPolygon
                      ? { color: e.target.value }
                      : { color: e.target.value, fillColor: e.target.value }
                  )
                }
                className="w-8 h-5 p-0 border border-[var(--gis-shadow-dark)] bg-transparent cursor-pointer"
                title="Pick custom color"
              />
              <span className="font-mono text-[10px] uppercase">{mainColorHex}</span>
            </div>

            {isPoint && (
              <label className="flex items-center gap-1.5 text-[10px]">
                <span>Outline:</span>
                <input
                  type="color"
                  value={strokeColorHex}
                  onChange={(e) => updateDraft({ strokeColor: e.target.value })}
                  className="w-6 h-5 p-0 border border-[var(--gis-shadow-dark)] bg-transparent cursor-pointer"
                  title="Pick marker outline color"
                />
              </label>
            )}
          </div>

          {/* Classic Palette Quick Swatches */}
          <div className="grid grid-cols-12 gap-[2px]">
            {QUICK_COLORS.map((swatch) => {
              const selected = mainColorHex === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() =>
                    updateDraft(
                      isPolygon ? { color: swatch } : { color: swatch, fillColor: swatch }
                    )
                  }
                  className={`h-[16px] border cursor-pointer ${
                    selected
                      ? "border-[#0a246a] outline-1 outline-[#0a246a]"
                      : "border-[var(--gis-shadow-dark)]"
                  }`}
                  style={{ backgroundColor: swatch }}
                  title={swatch}
                />
              );
            })}
          </div>
        </fieldset>

        {/* Polygon Fill Section */}
        {isPolygon && (
          <fieldset className="border border-[var(--gis-shadow)] shadow-[inset_1px_1px_0_var(--gis-highlight)] p-2 space-y-2">
            <legend className="px-1 text-[10px] font-bold">Polygon Fill</legend>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={fillColorHex}
                  onChange={(e) =>
                    updateDraft({
                      fillColor: e.target.value,
                      fillOpacity: draft.fillOpacity > 0 ? draft.fillOpacity : 0.25,
                    })
                  }
                  className="w-8 h-5 p-0 border border-[var(--gis-shadow-dark)] bg-transparent cursor-pointer"
                  title="Pick polygon fill color"
                />
                <span className="font-mono text-[10px] uppercase">
                  {draft.fillOpacity > 0 ? fillColorHex : "None"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateDraft({ fillColor: "transparent", fillOpacity: 0 })}
                className="gis-btn px-2 py-[2px] text-[10px]"
              >
                No Fill
              </button>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <label>Fill Opacity:</label>
                <span className="font-mono tabular-nums">
                  {Math.round(draft.fillOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={draft.fillOpacity}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  updateDraft({
                    fillOpacity: val,
                    fillColor:
                      val > 0 && draft.fillColor === "transparent" ? mainColorHex : draft.fillColor,
                  });
                }}
                className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
              />
            </div>
          </fieldset>
        )}

        {/* Size & Opacity Section */}
        <fieldset className="border border-[var(--gis-shadow)] shadow-[inset_1px_1px_0_var(--gis-highlight)] p-2 space-y-2">
          <legend className="px-1 text-[10px] font-bold">
            {isPoint ? "Size & Opacity" : isLine ? "Width, Style & Opacity" : "Border & Opacity"}
          </legend>

          {isPoint ? (
            <>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <label>Point Size (Radius):</label>
                  <span className="font-mono tabular-nums">{pointRadius.toFixed(1)} px</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="18"
                  step="0.5"
                  value={pointRadius}
                  onChange={(e) => updateDraft({ radius: parseFloat(e.target.value) })}
                  className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <label>Outline Width:</label>
                  <span className="font-mono tabular-nums">{draft.weight.toFixed(1)} px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="6"
                  step="0.5"
                  value={draft.weight}
                  onChange={(e) => updateDraft({ weight: parseFloat(e.target.value) })}
                  className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <label>{isLine ? "Line Size (Width):" : "Boundary Width:"}</label>
                  <span className="font-mono tabular-nums">{draft.weight.toFixed(1)} px</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="10"
                  step="0.5"
                  value={draft.weight}
                  onChange={(e) => updateDraft({ weight: parseFloat(e.target.value) })}
                  className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="text-[10px]">Line Pattern:</div>
                <div className="grid grid-cols-4 gap-1">
                  {DASH_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => updateDraft({ dashArray: preset.value })}
                      className={`gis-btn py-[2px] px-1 text-[10px] whitespace-nowrap ${
                        dashArray === preset.value ? "gis-btn-active font-bold text-[#0a246a]" : ""
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px]">
              <label>{isPolygon ? "Boundary Opacity:" : "Opacity:"}</label>
              <span className="font-mono tabular-nums">{Math.round(draft.opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={draft.opacity}
              onChange={(e) => updateDraft({ opacity: parseFloat(e.target.value) })}
              className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
            />
          </div>
        </fieldset>

        {/* Action Buttons */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleResetDraft}
            className="gis-btn px-2.5 py-1 text-[11px] flex items-center gap-1"
            title="Restore default symbology for this layer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleOk}
            className="gis-btn min-w-[72px] px-4 py-1 text-[11px] font-bold outline-1 outline-black -outline-offset-0"
            title="Apply changes immediately to layer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
