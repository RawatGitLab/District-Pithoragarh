import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Layers,
  Sliders,
  Compass,
  Folder,
  FolderOpen,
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
  Monitor,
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
  openSectionRequest?: { section: "basemap" | "measure"; seq: number } | null;
  onOpenSymbology?: (layerId: string) => void;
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
  satellite: "Satellite",
  terrain: "Terrain",
};

const TreeBox = ({ expanded }: { expanded: boolean }) => (
  <span className="w-[11px] h-[11px] inline-flex items-center justify-center bg-[var(--gis-well)] border border-[var(--gis-shadow)] text-[9px] leading-none font-mono text-[var(--gis-ink)] shrink-0">
    {expanded ? "−" : "+"}
  </span>
);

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
  openSectionRequest,
  onOpenSymbology,
}: SidebarProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    admin: true,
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
  const [isRootOpen, setIsRootOpen] = useState(true);
  const baseMapSectionRef = useRef<HTMLDivElement>(null);
  const measureSectionRef = useRef<HTMLDivElement>(null);
  const prevMeasureModeRef = useRef(measureMode);

  useEffect(() => {
    if (prevMeasureModeRef.current === "none" && measureMode !== "none") {
      setIsMeasureOpen(true);
    }
    prevMeasureModeRef.current = measureMode;
  }, [measureMode]);

  useEffect(() => {
    if (!openSectionRequest) return;
    if (openSectionRequest.section === "basemap") {
      setIsBaseMapOpen(true);
      setIsMeasureOpen(false);
      requestAnimationFrame(() => {
        baseMapSectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    } else if (openSectionRequest.section === "measure") {
      setIsMeasureOpen(true);
      requestAnimationFrame(() => {
        measureSectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    }
  }, [openSectionRequest]);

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
      { key: "admin", title: "Administrative Layer", icon: Settings, color: "#0a246a", items: [] as LayerConfig[] },
      { key: "urban", title: "Urban Development", icon: Building2, color: "#334155", items: [] as LayerConfig[] },
      { key: "irrigation", title: "Irrigation Layer", icon: Droplet, color: "#0369a1", items: [] as LayerConfig[] },
      { key: "education", title: "Education Layer", icon: GraduationCap, color: "#3730a3", items: [] as LayerConfig[] },
      { key: "health", title: "Health Layer", icon: Heart, color: "#be123c", items: [] as LayerConfig[] },
      { key: "police", title: "Police Layer", icon: Shield, color: "#1e3a8a", items: [] as LayerConfig[] },
      { key: "river", title: "River Layer", icon: Waves, color: "#0284c7", items: [] as LayerConfig[] },
      { key: "landuse", title: "Land-Use Layer", icon: Trees, color: "#15803d", items: [] as LayerConfig[] },
      { key: "other", title: "Other Layers", icon: Layers, color: "#4b4b4b", items: [] as LayerConfig[] },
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
    const handleSymbolClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!disabled) onOpenSymbology?.(layer.id);
    };

    if (layer.type === "point") {
      return (
        <span
          role="button"
          tabIndex={0}
          onClick={handleSymbolClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenSymbology?.(layer.id);
            }
          }}
          className="w-2.5 h-2.5 rounded-full inline-block shrink-0 border cursor-pointer hover:scale-125 transition-transform"
          style={{
            backgroundColor: layer.color,
            borderColor: layer.strokeColor || "rgba(0,0,0,0.45)",
            opacity: Math.max(0.25, layer.opacity),
            boxShadow:
              layer.color.toLowerCase() === "#ffffff" ? "0 0 0 1px rgba(0,0,0,0.45)" : undefined,
          }}
          title={`Open Symbology for ${layer.name}`}
        />
      );
    }
    if (layer.type === "linestring") {
      return (
        <span
          role="button"
          tabIndex={0}
          onClick={handleSymbolClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenSymbology?.(layer.id);
            }
          }}
          className="w-3.5 inline-block shrink-0 cursor-pointer hover:scale-y-125 transition-transform"
          style={{
            borderTopWidth: `${Math.min(Math.max(layer.weight, 1.5), 5)}px`,
            borderTopStyle: layer.dashArray ? "dashed" : "solid",
            borderTopColor: layer.color,
            opacity: Math.max(0.25, layer.opacity),
            boxShadow:
              layer.color.toLowerCase() === "#ffffff" ? "0 0 0 1px rgba(0,0,0,0.45)" : undefined,
          }}
          title={`Open Symbology for ${layer.name}`}
        />
      );
    }
    if (layer.type === "polygon") {
      return (
        <span
          role="button"
          tabIndex={0}
          onClick={handleSymbolClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpenSymbology?.(layer.id);
            }
          }}
          className="w-3 h-3 inline-block shrink-0 border-2 cursor-pointer hover:scale-110 transition-transform"
          style={{
            borderColor: layer.color,
            borderStyle: layer.dashArray ? "dashed" : "solid",
            backgroundColor:
              layer.fillOpacity > 0 && layer.fillColor !== "transparent"
                ? layer.fillColor
                : "transparent",
            opacity: Math.max(0.25, layer.opacity),
            boxShadow:
              layer.color.toLowerCase() === "#ffffff" ? "0 0 0 1px rgba(0,0,0,0.45)" : undefined,
          }}
          title={`Open Symbology for ${layer.name}`}
        />
      );
    }
    return (
      <span
        role="button"
        tabIndex={0}
        onClick={handleSymbolClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenSymbology?.(layer.id);
          }
        }}
        className="w-2.5 h-2.5 inline-block shrink-0 border border-black/30 cursor-pointer hover:scale-110 transition-transform"
        style={{ backgroundColor: layer.color || "#94a3b8" }}
        title={`Open Symbology for ${layer.name}`}
      />
    );
  };

  const renderBasemapIcon = (id: string) => {
    switch (id) {
      case "osm":
        return <MapIcon className="w-3.5 h-3.5 text-[#0a246a]" />;
      case "satellite":
        return <Satellite className="w-3.5 h-3.5 text-[#006e1a]" />;
      case "terrain":
        return <Mountain className="w-3.5 h-3.5 text-[#8a4b00]" />;
      default:
        return <Globe className="w-3.5 h-3.5 text-[#0a246a]" />;
    }
  };

  const renderLayerItem = (layer: LayerConfig) => (
    <div
      key={layer.id}
      className={`pl-3 pr-1.5 py-[3px] border-b border-dotted border-[var(--gis-grid)] last:border-b-0 ${
        layer.visible ? "bg-[var(--gis-row-hover)]" : "hover:bg-[var(--gis-row-hover)]"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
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
              layer.visible ? "font-bold text-[var(--gis-ink)]" : "text-[var(--gis-ink)]"
            }`}
            title={layer.name}
          >
            {layer.name}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onZoomToLayer(layer.name)}
          className="win2k-tool-btn w-[18px] h-[18px] flex items-center justify-center shrink-0"
          title={`Zoom map to ${layer.name}`}
        >
          <Compass className="w-3 h-3" />
        </button>
      </div>

      {layer.visible && (
        <div className="flex items-center gap-1.5 mt-1 pl-5">
          <button
            type="button"
            onClick={() => onOpenSymbology?.(layer.id)}
            className="w-4 h-3.5 p-0 border border-[var(--gis-shadow-dark)] cursor-pointer shrink-0 hover:scale-110 transition-transform"
            style={{ backgroundColor: layer.color }}
            title={`Open Symbology for ${layer.name}`}
          />
          <Sliders className="w-2.5 h-2.5 text-[var(--gis-ink-muted)] shrink-0" />
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={layer.opacity}
            onChange={(e) => updateLayerOpacity(layer.id, parseFloat(e.target.value))}
            className="w-full h-1.5 accent-[#0a246a] cursor-pointer"
            title="Adjust layer opacity"
          />
          <span className="text-[9px] font-mono tabular-nums text-[var(--gis-ink-muted)] w-6 text-right">
            {Math.round(layer.opacity * 100)}%
          </span>
        </div>
      )}
    </div>
  );

  if (isCollapsed) {
    return (
      <aside
        className={`relative z-10 w-[28px] shrink-0 gis-panel flex flex-col items-center py-1.5 gap-2 select-none ${
          disabled ? "opacity-50 pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => !disabled && setIsCollapsed(false)}
          className="gis-btn w-[20px] h-[20px] flex items-center justify-center"
          title="Open Tree Pane"
        >
          <PanelLeftOpen className="w-3 h-3" />
        </button>
        <span className="text-[10px] font-bold tracking-wide text-[var(--gis-ink)] [writing-mode:vertical-rl] rotate-180">
          Tree ({layers.length})
        </span>
      </aside>
    );
  }

  return (
    <aside
      className={`relative z-10 w-[256px] shrink-0 flex flex-col h-full min-h-0 select-none ${
        disabled ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {/* Classic Win2000 MMC "Tree" Tab Strip */}
      <div className="flex items-end justify-between px-[2px] pt-[2px] shrink-0">
        <div className="flex items-end gap-[2px]">
          <div className="bg-[var(--gis-chrome)] border-t border-l border-[var(--gis-highlight)] border-r border-r-[var(--gis-shadow-dark)] px-2.5 py-[2px] text-[11px] font-normal text-[var(--gis-ink)] relative top-[1px] z-10">
            Tree
          </div>
          <div className="px-2 py-[2px] text-[10px] text-[var(--gis-ink-muted)] font-mono tabular-nums">
            {totalFeatures.toLocaleString()} items
          </div>
        </div>
        <div className="flex items-center gap-[2px] pb-[2px]">
          <button
            type="button"
            onClick={() => toggleAllLayers(!anyLayerActive)}
            className="win2k-tool-btn w-[18px] h-[18px] flex items-center justify-center"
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
            className="win2k-tool-btn w-[18px] h-[18px] flex items-center justify-center"
            title="Collapse Tree pane"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Sunken White MMC Tree View Container */}
      <div className="flex-1 min-h-0 gis-sunken bg-[var(--gis-well)] overflow-y-auto gis-scroll p-1.5 text-[11px]">
        {/* Root Node (like "Computer Management (Local)") */}
        <button
          type="button"
          onClick={() => setIsRootOpen((p) => !p)}
          className="w-full flex items-center gap-1.5 py-[2px] px-1 text-left cursor-pointer hover:bg-[var(--gis-row-hover)]"
        >
          <TreeBox expanded={isRootOpen} />
          <Monitor className="w-3.5 h-3.5 text-[#0a246a] dark:text-[#8bb4f8] shrink-0" />
          <span className="font-bold text-[var(--gis-ink)] truncate">
            Pithoragarh GIS (Local)
          </span>
        </button>

        {isRootOpen && (
          <div className="ml-[5px] pl-[9px] border-l border-dotted border-[var(--gis-shadow)] mt-0.5 space-y-0.5">
            {/* Layer Groups Tree */}
            {groupedLayers.length > 0 ? (
              groupedLayers.map((group) => {
                const Icon = group.icon;
                const isOpen = openGroups[group.key];
                return (
                  <div key={group.key}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      className="w-full py-[2px] px-1 flex items-center gap-1.5 text-left cursor-pointer hover:bg-[var(--gis-row-hover)]"
                    >
                      <TreeBox expanded={isOpen} />
                      {isOpen ? (
                        <FolderOpen className="w-3.5 h-3.5 text-[#d4a017] shrink-0" />
                      ) : (
                        <Folder className="w-3.5 h-3.5 text-[#d4a017] shrink-0" />
                      )}
                      <Icon className="w-3 h-3 shrink-0" style={{ color: group.color }} />
                      <span className="text-[11px] text-[var(--gis-ink)] truncate">
                        {group.title} ({group.items.length})
                      </span>
                    </button>
                    {isOpen && (
                      <div className="ml-[5px] pl-[8px] border-l border-dotted border-[var(--gis-shadow)]">
                        {group.items.map(renderLayerItem)}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="ml-2 my-1 win2k-tooltip px-2 py-1.5 text-[10px] leading-snug">
                No vector layers loaded from database. Use <strong>Base Map Gallery</strong> or{" "}
                <strong>Spatial Measurements</strong> below to explore District Pithoragarh.
              </div>
            )}

            {/* Base Map Gallery Node */}
            <div ref={baseMapSectionRef} className="pt-1 relative z-10">
              <button
                type="button"
                onClick={handleToggleBaseMapGallery}
                aria-expanded={isBaseMapOpen}
                className={`w-full py-[2px] px-1 flex items-center gap-1.5 text-left cursor-pointer ${
                  isBaseMapOpen
                    ? "bg-[var(--gis-selection-bg)] text-[var(--gis-selection-ink)]"
                    : "hover:bg-[var(--gis-row-hover)] text-[var(--gis-ink)]"
                }`}
              >
                <TreeBox expanded={isBaseMapOpen} />
                <Globe
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isBaseMapOpen ? "text-[#a6caf0]" : "text-[#006e1a]"
                  }`}
                />
                <span className="font-bold truncate">Base Map Gallery</span>
              </button>

              {isBaseMapOpen && (
                <div className="ml-[5px] pl-[9px] border-l border-dotted border-[var(--gis-shadow)] pt-1.5 pb-1 pr-1">
                  <div className="grid grid-cols-3 gap-1">
                    {baseMaps.map((map) => {
                      const isSelected = activeBaseMap === map.id;
                      return (
                        <button
                          key={map.id}
                          type="button"
                          onClick={() => setBaseMap(map.id)}
                          title={map.desc}
                          className={`gis-btn px-1 py-1.5 flex flex-col items-center justify-center gap-1 text-center ${
                            isSelected ? "gis-btn-active font-bold text-[var(--gis-link)]" : ""
                          }`}
                        >
                          {renderBasemapIcon(map.id)}
                          <span className="text-[10px] leading-none truncate w-full">
                            {BASEMAP_LABEL[map.id] || map.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Spatial Measurements Node (with On-Screen-Keyboard inspired deep-navy keypad!) */}
            <div ref={measureSectionRef} className="pt-0.5 pb-1 relative z-10">
              <button
                type="button"
                onClick={handleToggleMeasureSection}
                aria-expanded={isMeasureOpen}
                className={`w-full py-[2px] px-1 flex items-center gap-1.5 text-left cursor-pointer ${
                  isMeasureOpen
                    ? "bg-[var(--gis-selection-bg)] text-[var(--gis-selection-ink)]"
                    : "hover:bg-[var(--gis-row-hover)] text-[var(--gis-ink)]"
                }`}
              >
                <TreeBox expanded={isMeasureOpen} />
                <Ruler
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isMeasureOpen ? "text-[#a6caf0]" : "text-[#a40000]"
                  }`}
                />
                <span className="font-bold truncate">Spatial Measurements</span>
              </button>

              {isMeasureOpen && (
                <div className="ml-[5px] pl-[9px] border-l border-dotted border-[var(--gis-shadow)] pt-1.5 pb-1 pr-1">
                  <div className="win2k-keypad p-1.5 space-y-1.5">
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMeasureMode(measureMode === "distance" ? "none" : "distance");
                          setMeasurePoints([]);
                        }}
                        className={`gis-btn py-1 px-1.5 text-[10px] font-bold flex items-center justify-center gap-1 ${
                          measureMode === "distance" ? "gis-btn-active text-[#0a246a]" : ""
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
                        className={`gis-btn py-1 px-1.5 text-[10px] font-bold flex items-center justify-center gap-1 ${
                          measureMode === "area" ? "gis-btn-active text-[#0a246a]" : ""
                        }`}
                      >
                        <Square className="w-2.5 h-2.5" />
                        <span>Area</span>
                      </button>
                    </div>

                    {measureMode === "none" ? (
                      <div className="win2k-tooltip p-1.5 text-[10px] leading-tight">
                        Pick Line or Area, then click points on the map.
                      </div>
                    ) : (
                      <>
                        <div className="win2k-tooltip p-1.5">
                          <div className="text-[9px] uppercase font-bold text-[#4b4b4b]">
                            {measureMode === "distance" ? "Distance" : "Area"} · {measurePoints.length} pts
                          </div>
                          <div className="text-[12px] font-bold font-mono tabular-nums text-[#0a246a]">
                            {measureMode === "distance"
                              ? formatDistance(totalDistanceMeters)
                              : measurePoints.length >= 3
                              ? formatArea(polygonAreaSqMeters)
                              : "Place ≥ 3 points"}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          {measurePoints.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                                className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-0.5"
                              >
                                <Undo className="w-2.5 h-2.5" />
                                Undo
                              </button>
                              <button
                                type="button"
                                onClick={() => setMeasurePoints([])}
                                className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-0.5 text-[#a40000]"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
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
                            className="gis-btn flex-1 py-1 text-[10px] font-bold flex items-center justify-center gap-0.5"
                            title="Exit spatial measurement mode"
                          >
                            <X className="w-2.5 h-2.5" />
                            Stop
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sunken Metadata Strip */}
      <div className="pt-[2px] flex gap-[2px] shrink-0 text-[10px]">
        <div className="win2k-tray flex-1 px-1.5 py-[2px] truncate">
          State: <strong className="font-mono tabular-nums">05</strong>
        </div>
        <div className="win2k-tray flex-1 px-1.5 py-[2px] truncate">
          District: <strong className="font-mono tabular-nums">062</strong>
        </div>
      </div>
    </aside>
  );
}
