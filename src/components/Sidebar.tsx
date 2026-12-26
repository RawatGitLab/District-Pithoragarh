import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Layers,
  Sliders,
  Compass,
  ChevronDown,
  ChevronRight,
  Ruler,
  Trash2,
  Undo,
  GraduationCap,
  Heart,
  Shield,
  Waves,
  Trees,
  Building2,
  Droplet,
  Settings,
  Globe,
  X,
  CheckSquare,
  Square,
  PanelLeftOpen,
  Map as MapIcon,
  Satellite,
  Mountain,
  Contrast,
  Moon,
} from "lucide-react";
import { LayerConfig, BaseMap } from "../types";

interface SidebarProps {
  layers: LayerConfig[];
  toggleLayer: (id: string) => void;
  updateLayerOpacity: (id: string, opacity: number) => void;
  updateLayerColor: (id: string, color: string) => void;
  activeBaseMap: string;
  setBaseMap: (id: string) => void;
  baseMaps: BaseMap[];
  onReset: () => void;
  totalFeatures: number;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  onZoomToLayer: (name: string) => void;
  toggleAllLayers: (visible: boolean) => void;
  measureMode: "none" | "distance" | "area";
  setMeasureMode: (mode: "none" | "distance" | "area") => void;
  measurePoints: { lat: number; lng: number }[];
  setMeasurePoints: React.Dispatch<React.SetStateAction<{ lat: number; lng: number }[]>>;
  disabled?: boolean;
  isOffline?: boolean;
}

const LAND_USE_NAMES = new Set([
  "agricultue_area",
  "barren_area",
  "dam",
  "forest_area",
  "lakes",
  "plantation_area",
  "river_bed",
  "sand",
  "towns",
  "landuse-agriculture",
  "dam-on-river",
]);

const isRiverLayer = (name: string) => {
  const lower = name.toLowerCase();
  return (
    lower.includes("river") ||
    lower.includes("lake") ||
    lower.includes("canal") ||
    lower.includes("water") ||
    lower.includes("dam")
  );
};

const isEducationLayer = (name: string) => {
  const lower = name.toLowerCase();
  return (
    lower.includes("education") ||
    lower.includes("school") ||
    lower.includes("college") ||
    lower.includes("collage") ||
    lower === "ps"
  );
};

const isHealthLayer = (name: string) => {
  const lower = name.toLowerCase();
  return (
    lower.includes("health") ||
    lower.includes("hospital") ||
    lower.includes("centre") ||
    lower.includes("center") ||
    lower.includes("clinic")
  );
};

const isPoliceLayer = (name: string) => {
  const lower = name.toLowerCase();
  return lower.includes("police") || lower.includes("fire");
};

const isUrbanDevelopmentLayer = (name: string) => {
  const lower = name.toLowerCase();
  return (
    lower.includes("cantonment") ||
    lower.includes("cnatonment") ||
    lower.includes("nagar") ||
    lower.includes("panchyat") ||
    lower.includes("parishad")
  );
};

const isIrrigationLayer = (name: string) => {
  const lower = name.toLowerCase();
  return (
    lower.includes("irrigation") ||
    lower.includes("lift_scheme") ||
    lower.includes("tube_well") ||
    lower.includes("tubewell")
  );
};

export const isAdministrativeLayer = (name: string) => {
  const lower = name.toLowerCase();
  if (
    isPoliceLayer(name) ||
    isHealthLayer(name) ||
    isEducationLayer(name) ||
    isRiverLayer(name) ||
    isUrbanDevelopmentLayer(name) ||
    isIrrigationLayer(name)
  ) {
    return false;
  }
  return (
    lower.includes("boundary") ||
    lower.includes("district") ||
    lower.includes("block") ||
    lower.includes("tehsil") ||
    lower.includes("tahsil") ||
    lower.includes("kotwali") ||
    lower.includes("thans")
  );
};

const isLandUseLayer = (name: string) => {
  const lower = name.toLowerCase();
  if (isRiverLayer(name)) return false;
  if (LAND_USE_NAMES.has(lower)) return true;
  return lower.includes("landuse") || lower.includes("land-use");
};

const BASEMAP_LABEL: Record<string, string> = {
  osm: "Streets",
  light: "Light",
  dark: "Dark",
  satellite: "Satellite",
  terrain: "Terrain",
  bhuvan: "Bhuvan",
};

export default function Sidebar({
  layers,
  toggleLayer,
  updateLayerOpacity,
  updateLayerColor,
  activeBaseMap,
  setBaseMap,
  baseMaps,
  totalFeatures,
  isCollapsed,
  setIsCollapsed,
  onZoomToLayer,
  toggleAllLayers,
  measureMode,
  setMeasureMode,
  measurePoints,
  setMeasurePoints,
  disabled = false,
}: SidebarProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    admin: false,
    urban: false,
    irrigation: false,
    education: false,
    health: false,
    police: false,
    river: false,
    landuse: false,
    other: true,
  });
  const [isBaseMapOpen, setIsBaseMapOpen] = useState(false);
  const [isMeasureOpen, setIsMeasureOpen] = useState(false);
  const baseMapSectionRef = useRef<HTMLDivElement>(null);
  const prevMeasureModeRef = useRef(measureMode);

  useEffect(() => {
    if (prevMeasureModeRef.current === "none" && measureMode !== "none") {
      setIsMeasureOpen(true);
    }
    prevMeasureModeRef.current = measureMode;
  }, [measureMode]);

  const handleToggleBaseMapGallery = () => {
    if (!isBaseMapOpen || isMeasureOpen) {
      setIsBaseMapOpen(true);
      setIsMeasureOpen(false);
      requestAnimationFrame(() => {
        baseMapSectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    } else {
      setIsBaseMapOpen(false);
    }
  };

  const handleToggleMeasureSection = () => {
    setIsMeasureOpen((prev) => !prev);
  };

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const anyLayerActive = useMemo(() => layers.some((l) => l.visible), [layers]);

  const groupedLayers = useMemo(() => {
    const groups = [
      { key: "admin", title: "ADMINISTRATIVE LAYER", icon: Settings, color: "#1c4e8a", items: [] as LayerConfig[] },
      { key: "urban", title: "URBAN DEVELOPMENT", icon: Building2, color: "#334155", items: [] as LayerConfig[] },
      { key: "irrigation", title: "IRRIGATION LAYER", icon: Droplet, color: "#0369a1", items: [] as LayerConfig[] },
      { key: "education", title: "EDUCATION LAYER", icon: GraduationCap, color: "#3730a3", items: [] as LayerConfig[] },
      { key: "health", title: "HEALTH LAYER", icon: Heart, color: "#be123c", items: [] as LayerConfig[] },
      { key: "police", title: "POLICE LAYER", icon: Shield, color: "#1e3a8a", items: [] as LayerConfig[] },
      { key: "river", title: "RIVER LAYER", icon: Waves, color: "#0284c7", items: [] as LayerConfig[] },
      { key: "landuse", title: "LAND-USE LAYER", icon: Trees, color: "#15803d", items: [] as LayerConfig[] },
      { key: "other", title: "OTHER LAYERS", icon: Layers, color: "#55524c", items: [] as LayerConfig[] },
    ];

    layers.forEach((layer) => {
      if (isAdministrativeLayer(layer.name)) groups[0].items.push(layer);
      else if (isUrbanDevelopmentLayer(layer.name)) groups[1].items.push(layer);
      else if (isIrrigationLayer(layer.name)) groups[2].items.push(layer);
      else if (isEducationLayer(layer.name)) groups[3].items.push(layer);
      else if (isHealthLayer(layer.name)) groups[4].items.push(layer);
      else if (isPoliceLayer(layer.name)) groups[5].items.push(layer);
      else if (isRiverLayer(layer.name)) groups[6].items.push(layer);
      else if (isLandUseLayer(layer.name)) groups[7].items.push(layer);
      else groups[8].items.push(layer);
    });

    return groups.filter((g) => g.items.length > 0);
  }, [layers]);

  const getHaversineDistance = (
    p1: { lat: number; lng: number },
    p2: { lat: number; lng: number }
  ) => {
    const R = 6371000;
    const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
    const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
    const lat1 = (p1.lat * Math.PI) / 180;
    const lat2 = (p2.lat * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const totalDistanceMeters = useMemo(() => {
    if (measurePoints.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < measurePoints.length - 1; i++) {
      total += getHaversineDistance(measurePoints[i], measurePoints[i + 1]);
    }
    return total;
  }, [measurePoints]);

  const polygonAreaSqMeters = useMemo(() => {
    if (measurePoints.length < 3) return 0;
    const avgLat = measurePoints.reduce((acc, p) => acc + p.lat, 0) / measurePoints.length;
    const refLat = (avgLat * Math.PI) / 180;
    const R = 6371000;
    const projected = measurePoints.map((p) => ({
      x: ((p.lng * Math.PI) / 180) * R * Math.cos(refLat),
      y: ((p.lat * Math.PI) / 180) * R,
    }));
    let area = 0;
    for (let i = 0; i < projected.length; i++) {
      const j = (i + 1) % projected.length;
      area += projected[i].x * projected[j].y - projected[j].x * projected[i].y;
    }
    return Math.abs(area) / 2;
  }, [measurePoints]);

  const formatDistance = (meters: number) =>
    meters < 1000 ? `${meters.toFixed(1)} m` : `${(meters / 1000).toFixed(2)} km`;

  const formatArea = (sqMeters: number) => {
    if (sqMeters < 100000) return `${sqMeters.toFixed(1)} m²`;
    return `${(sqMeters / 1000000).toFixed(3)} km² (${(sqMeters / 10000).toFixed(1)} Ha)`;
  };

  const renderLayerSymbol = (layer: LayerConfig) => {
    if (layer.type === "point") {
      return (
        <span
          className="w-2.5 h-2.5 rounded-full inline-block shrink-0 border border-black/30"
          style={{ backgroundColor: layer.color }}
        />
      );
    }
    if (layer.type === "linestring") {
      return (
        <span
          className="w-3.5 h-[3px] inline-block shrink-0"
          style={{ backgroundColor: layer.color }}
        />
      );
    }
    if (layer.type === "polygon") {
      return (
        <span
          className="w-3 h-3 inline-block shrink-0 border-2"
          style={{
            borderColor: layer.color,
            backgroundColor: "transparent",
            boxShadow:
              layer.color.toLowerCase() === "#ffffff" ? "0 0 0 1px rgba(0,0,0,0.4)" : undefined,
          }}
        />
      );
    }
    return <span className="w-2.5 h-2.5 inline-block shrink-0 bg-slate-400 border border-black/30" />;
  };

  const renderBasemapIcon = (id: string) => {
    switch (id) {
      case "osm":
        return <MapIcon className="w-4 h-4 text-[#1c4e8a]" />;
      case "satellite":
        return <Satellite className="w-4 h-4 text-[#15803d]" />;
      case "terrain":
        return <Mountain className="w-4 h-4 text-[#92400e]" />;
      case "light":
        return <Contrast className="w-4 h-4 text-[#475569]" />;
      case "dark":
        return <Moon className="w-4 h-4 text-[#1e293b]" />;
      default:
        return <Globe className="w-4 h-4 text-[#b45309]" />;
    }
  };

  const renderLayerItem = (layer: LayerConfig) => (
    <div
      key={layer.id}
      className="px-2.5 py-2 border-b border-[var(--gis-grid)] last:border-b-0 hover:bg-[var(--gis-row-hover)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="checkbox"
            className="gis-checkbox"
            checked={layer.visible}
            onChange={() => toggleLayer(layer.id)}
            aria-label={`Toggle ${layer.name}`}
          />
          {renderLayerSymbol(layer)}
          <span
            className={`text-[11px] truncate ${
              layer.visible ? "font-bold text-[var(--gis-ink)]" : "font-medium text-[var(--gis-ink-muted)]"
            }`}
            title={layer.name}
          >
            {layer.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onZoomToLayer(layer.name)}
          className="gis-btn w-5 h-5 flex items-center justify-center shrink-0"
          title={`Zoom map to ${layer.name}`}
        >
          <Compass className="w-3 h-3" />
        </button>
      </div>

      {layer.visible && (
        <div className="flex items-center gap-2 mt-1.5 pl-5">
          <input
            type="color"
            value={layer.color}
            onChange={(e) => updateLayerColor(layer.id, e.target.value)}
            className="w-4 h-4 p-0 border border-[var(--gis-shadow-dark)] bg-transparent cursor-pointer shrink-0"
            title="Change layer color"
          />
          <Sliders className="w-3 h-3 text-[var(--gis-ink-muted)] shrink-0" />
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={layer.opacity}
            onChange={(e) => updateLayerOpacity(layer.id, parseFloat(e.target.value))}
            className="w-full h-1.5 accent-[var(--gis-title-mid)] cursor-pointer"
            title="Adjust layer opacity"
          />
          <span className="text-[9px] font-mono tabular-nums text-[var(--gis-ink-muted)] w-7 text-right">
            {Math.round(layer.opacity * 100)}%
          </span>
        </div>
      )}
    </div>
  );

  if (isCollapsed) {
    return (
      <aside
        className={`w-[30px] shrink-0 gis-panel flex flex-col items-center py-2 gap-3 select-none ${
          disabled ? "opacity-50 pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => !disabled && setIsCollapsed(false)}
          className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
          title="Open Geo Spatial Server panel"
        >
          <PanelLeftOpen className="w-3.5 h-3.5" />
        </button>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[var(--gis-ink-muted)] [writing-mode:vertical-rl] rotate-180">
          Layers ({layers.length})
        </span>
      </aside>
    );
  }

  return (
    <aside
      className={`relative z-10 w-[254px] shrink-0 gis-panel flex flex-col h-full min-h-0 select-none ${
        disabled ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {/* Top Server Header */}
      <div className="px-2.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 flex items-center justify-center shrink-0">
            <Globe className="w-6 h-6 text-[#1e6a6a] dark:text-teal-400" strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-[var(--gis-ink)] truncate leading-tight">
              Geo Spatial Server
            </div>
            <div className="text-[10px] text-[var(--gis-ink-muted)] truncate leading-tight">
              MongoDB Database
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleAllLayers(!anyLayerActive)}
            className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
            title={anyLayerActive ? "Hide all layers" : "Show all layers"}
          >
            {anyLayerActive ? (
              <CheckSquare className="w-3 h-3 text-[var(--gis-link)]" />
            ) : (
              <Square className="w-3 h-3 text-[var(--gis-ink-muted)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
            title="Collapse Layers pane"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="gis-divider-h mx-1.5" />

      {/* Scrollable Middle */}
      <div className="flex-1 overflow-y-auto gis-scroll p-2 space-y-2.5 min-h-0">
        {/* Layers Section Title */}
        <div className="flex items-center justify-between px-0.5 pt-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--gis-ink)]">
            <Layers className="w-3.5 h-3.5 text-[var(--gis-ink-muted)]" />
            <span>
              LAYERS <span className="font-mono tabular-nums">[{layers.length}]</span>
            </span>
          </div>
          <span className="text-[10px] font-bold text-[var(--gis-link)] font-mono tabular-nums">
            {totalFeatures.toLocaleString()} Geometries Loaded
          </span>
        </div>

        {/* Layer Groups */}
        {groupedLayers.length > 0 ? (
          <div className="space-y-1.5">
            {groupedLayers.map((group) => {
              const Icon = group.icon;
              const isOpen = openGroups[group.key];
              return (
                <div key={group.key} className="gis-raised">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--gis-chrome-light)]"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: group.color }} />
                      <span className="text-[10px] font-bold text-[var(--gis-ink)] truncate">
                        {group.title} ({group.items.length})
                      </span>
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 text-[var(--gis-ink-muted)] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 text-[var(--gis-ink-muted)] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="gis-sunken m-1 max-h-52 overflow-y-auto gis-scroll">
                      {group.items.map(renderLayerItem)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="gis-sunken p-2.5 text-[10px] text-[var(--gis-ink-muted)] leading-snug">
            No vector layers loaded from MongoDB. Use <strong>Base Map Gallery</strong>,{" "}
            <strong>Spatial Measurements</strong>, or the district towns table to explore.
          </div>
        )}

        <div className="gis-divider-h" />

        {/* Base Map Gallery */}
        <div ref={baseMapSectionRef} className="space-y-1.5 relative z-10">
          <button
            type="button"
            onClick={handleToggleBaseMapGallery}
            aria-expanded={isBaseMapOpen}
            className="w-full px-1 py-1 flex items-center gap-1.5 text-left cursor-pointer hover:bg-[var(--gis-chrome-light)]"
          >
            <Globe className="w-3.5 h-3.5 text-[#15803d] shrink-0" />
            <span className="text-[11px] font-bold text-[var(--gis-ink)]">
              BASE MAP GALLERY
            </span>
            {isBaseMapOpen ? (
              <ChevronDown className="w-3 h-3 text-[var(--gis-ink-muted)]" />
            ) : (
              <ChevronRight className="w-3 h-3 text-[var(--gis-ink-muted)]" />
            )}
          </button>

          {isBaseMapOpen && (
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {baseMaps.map((map) => {
                const isSelected = activeBaseMap === map.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    onClick={() => setBaseMap(map.id)}
                    title={map.desc}
                    className={`gis-btn p-1.5 flex items-center gap-1.5 text-left ${
                      isSelected ? "gis-btn-active bg-[var(--gis-accent-soft)]" : ""
                    }`}
                  >
                    {renderBasemapIcon(map.id)}
                    <span
                      className={`text-[10px] truncate ${
                        isSelected ? "font-bold text-[var(--gis-link)]" : "font-medium"
                      }`}
                    >
                      {BASEMAP_LABEL[map.id] || map.name}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Spatial Measurements */}
        <div className="space-y-1.5 relative z-10">
          <button
            type="button"
            onClick={handleToggleMeasureSection}
            aria-expanded={isMeasureOpen}
            className="w-full px-1 py-1 flex items-center gap-1.5 text-left cursor-pointer hover:bg-[var(--gis-chrome-light)]"
          >
            <Ruler className="w-3.5 h-3.5 text-[#be123c] shrink-0" />
            <span className="text-[11px] font-bold text-[var(--gis-ink)]">
              SPATIAL MEASUREMENTS
            </span>
            {isMeasureOpen ? (
              <ChevronDown className="w-3 h-3 text-[var(--gis-ink-muted)]" />
            ) : (
              <ChevronRight className="w-3 h-3 text-[var(--gis-ink-muted)]" />
            )}
          </button>

          {isMeasureOpen && (
            <div className="gis-raised p-2 space-y-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode(measureMode === "distance" ? "none" : "distance");
                    setMeasurePoints([]);
                  }}
                  className={`gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-1 ${
                    measureMode === "distance" ? "gis-btn-active text-[var(--gis-link)]" : ""
                  }`}
                >
                  <Ruler className="w-3 h-3" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode(measureMode === "area" ? "none" : "area");
                    setMeasurePoints([]);
                  }}
                  className={`gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-1 ${
                    measureMode === "area" ? "gis-btn-active text-[var(--gis-link)]" : ""
                  }`}
                >
                  <Square className="w-2.5 h-2.5" />
                  <span>Area</span>
                </button>
              </div>

              {measureMode === "none" ? (
                <div className="gis-sunken p-2 text-[10px] text-[var(--gis-ink-muted)]">
                  Pick Line or Area, then click points on the map.
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="gis-sunken p-2">
                    <div className="text-[9px] uppercase font-bold text-[var(--gis-ink-muted)]">
                      {measureMode === "distance" ? "Cumulative Distance" : "Enclosed Area"}
                    </div>
                    <div className="text-[12px] font-bold font-mono tabular-nums text-[var(--gis-link)]">
                      {measureMode === "distance"
                        ? formatDistance(totalDistanceMeters)
                        : measurePoints.length >= 3
                        ? formatArea(polygonAreaSqMeters)
                        : "Place ≥ 3 points"}
                    </div>
                    <div className="text-[9px] text-[var(--gis-ink-muted)] font-mono">
                      Vertices: {measurePoints.length}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {measurePoints.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                          className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-1"
                        >
                          <Undo className="w-3 h-3" />
                          Undo
                        </button>
                        <button
                          type="button"
                          onClick={() => setMeasurePoints([])}
                          className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-1 text-[var(--gis-status-err)]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Clear
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMeasureMode("none");
                        setMeasurePoints([]);
                      }}
                      className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-1"
                      title="Exit spatial measurement mode"
                    >
                      <X className="w-3 h-3" />
                      Stop
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pinned Bottom Metadata Footer */}
      <div className="gis-divider-h mx-1.5" />
      <div className="px-3 py-2 text-[10px] space-y-0.5 shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-[var(--gis-ink-muted)]">State Code (Uttarakhand):</span>
          <strong className="font-mono tabular-nums text-[var(--gis-ink)]">05</strong>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--gis-ink-muted)]">District (Pithoragarh):</span>
          <strong className="font-mono tabular-nums text-[var(--gis-ink)]">062</strong>
        </div>
      </div>
    </aside>
  );
}
