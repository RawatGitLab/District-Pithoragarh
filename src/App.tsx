import { useEffect, useState, useMemo, useRef } from "react";
import { GisFeature, LayerConfig, BaseMap } from "./types";
import { KeyPlace } from "./constants/keyPlaces";
import Sidebar, { isAdministrativeLayer } from "./components/Sidebar";
import MapComponent from "./components/MapComponent";
import AttributeTable from "./components/AttributeTable";
import ThemeToggle from "./components/ThemeToggle";
import Login from "./components/Login";
import SymbologyWindow from "./components/SymbologyWindow";
import {
  Layers,
  Table,
  Loader2,
  ServerCrash,
  RefreshCw,
  LogOut,
  Globe,
  X,
  Info,
  Monitor,
  Minus,
  Square,
  Maximize2,
  Ruler,
  FolderOpen,
  Undo,
  Trash2,
  Map as MapIcon,
  Sun,
  Moon,
  ChevronRight,
  Compass,
  HelpCircle,
  Palette,
} from "lucide-react";

type OpenMenu = "file" | "edit" | "view" | "layers" | "tools" | "help" | null;

export default function App() {
  const [features, setFeatures] = useState<GisFeature[]>([]);
  const [layers, setLayers] = useState<LayerConfig[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  // Authentication
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem("geoportal_auth") === "true";
  });

  // Windows 2000 Desktop / Window Management State
  const [isWindowMinimized, setIsWindowMinimized] = useState<boolean>(false);
  const [isWindowMaximized, setIsWindowMaximized] = useState<boolean>(true);
  const [isMeasureWindowOpen, setIsMeasureWindowOpen] = useState<boolean>(false);
  const [isStartMenuOpen, setIsStartMenuOpen] = useState<boolean>(false);
  const [sidebarOpenRequest, setSidebarOpenRequest] = useState<{
    section: "basemap" | "measure";
    seq: number;
  } | null>(null);
  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
  );

  // Docked Panes & Menus
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isTableCollapsed, setIsTableCollapsed] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [showHelpDialog, setShowHelpDialog] = useState<boolean>(false);
  const [fitExtentTrigger, setFitExtentTrigger] = useState<number>(0);

  // Map & Interaction State
  const [activeBaseMap, setActiveBaseMap] = useState<string>("satellite");
  const activeBaseMapRef = useRef<string>(activeBaseMap);
  const customColoredLayerIdsRef = useRef<Set<string>>(new Set());
  const defaultAdminColorsRef = useRef<Record<string, { color: string; fillColor: string }>>({});
  const defaultLayerStylesRef = useRef<Record<string, Partial<LayerConfig>>>({});
  const [symbologyLayerId, setSymbologyLayerId] = useState<string | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<GisFeature | null>(null);
  const [hoveredFeature, setHoveredFeature] = useState<GisFeature | null>(null);
  const [zoomToLayerName, setZoomToLayerName] = useState<string | null>(null);
  const [selectedKeyPlaceId, setSelectedKeyPlaceId] = useState<string | null>(null);

  // Measurement State
  const [measureMode, setMeasureMode] = useState<"none" | "distance" | "area">("none");
  const [measurePoints, setMeasurePoints] = useState<{ lat: number; lng: number }[]>([]);

  // Theme State (Default Light — Classic Windows 2000)
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const timer = setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const requestSidebarSection = (section: "basemap" | "measure") => {
    setIsWindowMinimized(false);
    setIsSidebarCollapsed(false);
    setSidebarOpenRequest((prev) => ({ section, seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleLoginSuccess = () => {
    sessionStorage.setItem("geoportal_auth", "true");
    setIsAuthenticated(true);
    setIsWindowMinimized(false);
    setIsSidebarCollapsed(false);
    setIsTableCollapsed(false);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("geoportal_auth");
    setIsAuthenticated(false);
    setOpenMenu(null);
    setIsStartMenuOpen(false);
  };

  const handleSelectKeyPlace = (place: KeyPlace) => {
    setSelectedKeyPlaceId(place.id);
    setIsTableCollapsed(false);
  };

  // Standard Basemaps (served via same-origin proxy with automatic fallback)
  const baseMaps: BaseMap[] = useMemo(
    () => [
      {
        id: "osm",
        name: "OpenStreetMap",
        url: "/api/tiles/osm/{z}/{x}/{y}",
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        thumbnail: "",
        desc: "Standard road map style",
      },
      {
        id: "satellite",
        name: "Esri Satellite",
        url: "/api/tiles/satellite/{z}/{x}/{y}",
        attribution: "Tiles &copy; Esri",
        thumbnail: "",
        desc: "Global high-res satellite photos",
      },
      {
        id: "terrain",
        name: "Esri Terrain",
        url: "/api/tiles/terrain/{z}/{x}/{y}",
        attribution: "Tiles &copy; Esri",
        thumbnail: "",
        desc: "Topographic outline contouring",
      },
    ],
    []
  );

  useEffect(() => {
    fetchFeatures();
  }, []);

  const fetchFeatures = async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(force ? "/api/features?force=true" : "/api/features");
      if (!response.ok) throw new Error(`Server responded with ${response.status}`);
      const data = await response.json();
      if (!data.success) throw new Error(data.error || "Unknown database fetching error");

      setIsOffline(Boolean(data.offline));

      const rawFeatures: GisFeature[] = (data.features || []).filter((feat: any) => {
        const layerName =
          feat?.properties?.layer || feat?.properties?.Layer || feat?.properties?.LAYER || "";
        return layerName !== "Health-Ayurvedic-Centres";
      });

      const gisFeatures = rawFeatures.map((feat) => {
        const props = feat.properties || {};
        let layerName = props.layer || props.Layer || props.LAYER || "";
        if (
          layerName === "River-Perennial" ||
          layerName === "River-Perennial(1965)" ||
          layerName === "River-Perennial  (1965)"
        ) {
          layerName = "River-Perennial  (1965)";
        } else if (
          layerName === "River-Non-Perennial" ||
          layerName === "River-Non-Perennial(1965)" ||
          layerName === "River-Non-Perennial  (1965)"
        ) {
          layerName = "River-Non-Perennial  (1965)";
        }
        return {
          ...feat,
          properties: { ...props, layer: layerName, Layer: layerName, LAYER: layerName },
        };
      });

      setFeatures(gisFeatures);
      buildLayerConfiguration(gisFeatures);
      setLoading(false);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred while fetching GIS data.");
      setLoading(false);
    }
  };

  const buildLayerConfiguration = (loadedFeatures: GisFeature[]) => {
    const layerCounts: Record<string, number> = {};
    const layerTypes: Record<string, "point" | "linestring" | "polygon" | "unknown"> = {};

    loadedFeatures.forEach((feat) => {
      const layerName =
        feat.properties.layer ||
        feat.properties.Layer ||
        feat.properties.LAYER ||
        "General Feature";
      layerCounts[layerName] = (layerCounts[layerName] || 0) + 1;

      const geomType = feat.geometry?.type;
      if (geomType) {
        const lower = geomType.toLowerCase();
        if (lower.includes("point")) layerTypes[layerName] = "point";
        else if (lower.includes("line")) layerTypes[layerName] = "linestring";
        else if (lower.includes("polygon")) layerTypes[layerName] = "polygon";
        else if (!layerTypes[layerName]) layerTypes[layerName] = "unknown";
      } else if (!layerTypes[layerName]) {
        layerTypes[layerName] = "unknown";
      }
    });

    const sortPriority = (type: string) =>
      type === "polygon" ? 1 : type === "linestring" ? 2 : type === "point" ? 3 : 4;
    const layerNames = Object.keys(layerCounts).sort(
      (a, b) => sortPriority(layerTypes[a]) - sortPriority(layerTypes[b])
    );

    const configuration: LayerConfig[] = layerNames.map((name, index) => {
      const type = layerTypes[name] || "unknown";
      let color = "#000000";
      let fillColor = "transparent";
      let weight = 2;
      let opacity = 0.85;
      let fillOpacity = 0;

      const lowerName = name.toLowerCase();
      if (type === "polygon") {
        color = "#000000";
        weight = 2.5;
        opacity = 1.0;
      } else if (lowerName.includes("village")) {
        color = "#ec4899";
        fillColor = "#f472b6";
        weight = 1.5;
        opacity = 0.95;
      } else if (
        lowerName.includes("river") ||
        lowerName.includes("canal") ||
        lowerName.includes("water")
      ) {
        color = "#0ea5e9";
        weight = 2.5;
        opacity = 1.0;
      } else if (lowerName.includes("road")) {
        color = "#f97316";
        weight = 2.0;
        opacity = 0.9;
      } else if (type === "linestring") {
        const hue = (index * 137.5) % 360;
        color = `hsl(${hue}, 75%, 50%)`;
        weight = 2.0;
        opacity = 0.9;
      } else {
        const hue = (index * 137.5) % 360;
        color = `hsl(${hue}, 70%, 45%)`;
        fillColor = `hsl(${hue}, 70%, 65%)`;
      }

      const layerId = `layer-${index}-${name.replace(/\s+/g, "-")}`;
      const defaultRadius =
        type === "point" ? (lowerName.includes("village") ? 4.5 : 6) : undefined;
      const defaultStrokeColor = type === "point" ? "#ffffff" : undefined;
      const defaultWeight = type === "point" ? 1.2 : weight;
      const defaultDashArray = "";

      defaultLayerStylesRef.current[layerId] = {
        color,
        fillColor,
        opacity,
        fillOpacity,
        weight: defaultWeight,
        radius: defaultRadius,
        strokeColor: defaultStrokeColor,
        dashArray: defaultDashArray,
      };

      if (isAdministrativeLayer(name)) {
        defaultAdminColorsRef.current[layerId] = { color, fillColor };
        if (activeBaseMapRef.current === "satellite") {
          color = "#ffffff";
          fillColor = type === "polygon" ? "transparent" : "#ffffff";
        }
      }

      return {
        id: layerId,
        name,
        visible: lowerName === "district-boundary" || lowerName === "district_boundary",
        type,
        color,
        fillColor,
        opacity,
        fillOpacity,
        weight: defaultWeight,
        radius: defaultRadius,
        strokeColor: defaultStrokeColor,
        dashArray: defaultDashArray,
        itemCount: layerCounts[name],
      };
    });

    customColoredLayerIdsRef.current.clear();
    setLayers(configuration);
  };

  // Switch default administrative layer colors to white on Satellite view and restore otherwise
  useEffect(() => {
    activeBaseMapRef.current = activeBaseMap;
    setLayers((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((layer) => {
        if (!isAdministrativeLayer(layer.name) || customColoredLayerIdsRef.current.has(layer.id)) {
          return layer;
        }
        if (activeBaseMap === "satellite") {
          const targetFill = layer.type === "polygon" ? "transparent" : "#ffffff";
          if (layer.color === "#ffffff" && layer.fillColor === targetFill) return layer;
          changed = true;
          return { ...layer, color: "#ffffff", fillColor: targetFill };
        }
        const defaults = defaultAdminColorsRef.current[layer.id];
        if (!defaults) return layer;
        if (layer.color === defaults.color && layer.fillColor === defaults.fillColor) return layer;
        changed = true;
        return { ...layer, color: defaults.color, fillColor: defaults.fillColor };
      });
      return changed ? next : prev;
    });
  }, [activeBaseMap]);

  const toggleLayer = (id: string) => {
    setLayers((prev) => {
      const target = prev.find((l) => l.id === id);
      if (target && target.visible && selectedFeature) {
        const featLayerName =
          selectedFeature.properties.layer ||
          selectedFeature.properties.Layer ||
          selectedFeature.properties.LAYER;
        if (featLayerName === target.name) setSelectedFeature(null);
      }
      return prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l));
    });
  };

  const updateLayerOpacity = (id: string, opacity: number) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, opacity } : l)));
  };

  const updateLayerColor = (id: string, color: string) => {
    customColoredLayerIdsRef.current.add(id);
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, color, fillColor: color } : l)));
  };

  const updateLayerStyle = (id: string, updates: Partial<LayerConfig>) => {
    if ("color" in updates || "fillColor" in updates || "strokeColor" in updates) {
      customColoredLayerIdsRef.current.add(id);
    }
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...updates } : l)));
  };

  const resetLayerStyle = (id: string) => {
    const defaults = defaultLayerStylesRef.current[id];
    if (!defaults) return;
    customColoredLayerIdsRef.current.delete(id);
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const isSatAdmin = activeBaseMapRef.current === "satellite" && isAdministrativeLayer(l.name);
        return {
          ...l,
          ...defaults,
          color: isSatAdmin ? "#ffffff" : defaults.color ?? l.color,
          fillColor: isSatAdmin
            ? l.type === "polygon"
              ? "transparent"
              : "#ffffff"
            : defaults.fillColor ?? l.fillColor,
        };
      })
    );
  };

  const handleApplySymbology = (
    id: string,
    updates: Partial<LayerConfig>,
    isReset?: boolean
  ) => {
    if (isReset) {
      resetLayerStyle(id);
      return;
    }
    updateLayerStyle(id, updates);
  };

  const activeSymbologyLayer = useMemo(
    () => (symbologyLayerId ? layers.find((l) => l.id === symbologyLayerId) ?? null : null),
    [layers, symbologyLayerId]
  );

  const activeSymbologyDefaultStyle = useMemo<Partial<LayerConfig> | undefined>(() => {
    if (!activeSymbologyLayer) return undefined;
    const base = defaultLayerStylesRef.current[activeSymbologyLayer.id];
    if (!base) return undefined;
    const isSatAdmin =
      activeBaseMap === "satellite" && isAdministrativeLayer(activeSymbologyLayer.name);
    if (!isSatAdmin) return base;
    return {
      ...base,
      color: "#ffffff",
      fillColor: activeSymbologyLayer.type === "polygon" ? "transparent" : "#ffffff",
    };
  }, [activeSymbologyLayer, activeBaseMap]);

  const handleResetToExtent = () => {
    setIsWindowMinimized(false);
    setSelectedFeature(null);
    setHoveredFeature(null);
    setSelectedKeyPlaceId(null);
    setMeasureMode("none");
    setMeasurePoints([]);
    setFitExtentTrigger((c) => c + 1);
  };

  const toggleAllLayers = (visible: boolean) => {
    setLayers((prev) => prev.map((l) => ({ ...l, visible })));
  };

  // Measurement live summary for the floating On-Screen-Keyboard style Measure Window
  const measureSummaryText = useMemo(() => {
    if (measureMode === "distance") {
      if (measurePoints.length < 2) return "0.0 m";
      const R = 6371000;
      let meters = 0;
      for (let i = 0; i < measurePoints.length - 1; i++) {
        const p1 = measurePoints[i];
        const p2 = measurePoints[i + 1];
        const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
        const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.sin(dLng / 2) ** 2 *
            Math.cos((p1.lat * Math.PI) / 180) *
            Math.cos((p2.lat * Math.PI) / 180);
        meters += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }
      return meters < 1000 ? `${meters.toFixed(1)} m` : `${(meters / 1000).toFixed(2)} km`;
    }
    if (measureMode === "area") {
      if (measurePoints.length < 3) return "Place ≥ 3 pts";
      const avgLat = measurePoints.reduce((s, p) => s + p.lat, 0) / measurePoints.length;
      const refLat = (avgLat * Math.PI) / 180;
      const R = 6371000;
      const pts = measurePoints.map((p) => ({
        x: ((p.lng * Math.PI) / 180) * R * Math.cos(refLat),
        y: ((p.lat * Math.PI) / 180) * R,
      }));
      let area = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
      }
      const sqM = Math.abs(area) / 2;
      return sqM < 100000 ? `${sqM.toFixed(1)} m²` : `${(sqM / 1000000).toFixed(3)} km²`;
    }
    return "Select Line or Area";
  }, [measureMode, measurePoints]);

  const menuDefinitions: Record<
    Exclude<OpenMenu, null>,
    Array<{ label: string; action: () => void; divider?: boolean }>
  > = {
    file: [
      { label: "Sync Database", action: () => fetchFeatures(true) },
      { label: "Reset District Extent", action: handleResetToExtent, divider: true },
      { label: "Minimize Console", action: () => setIsWindowMinimized(true) },
      { label: "Log Off...", action: handleLogout },
    ],
    edit: [
      {
        label: "Clear Selection",
        action: () => {
          setSelectedFeature(null);
          setSelectedKeyPlaceId(null);
        },
      },
      {
        label: "Clear Measurements",
        action: () => {
          setMeasureMode("none");
          setMeasurePoints([]);
        },
      },
    ],
    view: [
      {
        label: isSidebarCollapsed ? "Show Tree Pane" : "Hide Tree Pane",
        action: () => setIsSidebarCollapsed((p) => !p),
      },
      {
        label: isTableCollapsed ? "Show Attribute Table" : "Hide Attribute Table",
        action: () => setIsTableCollapsed((p) => !p),
        divider: true,
      },
      {
        label: isWindowMaximized ? "Restore Window" : "Maximize Window",
        action: () => {
          setIsWindowMinimized(false);
          setIsWindowMaximized((p) => !p);
        },
      },
      { label: "Fit District Extent", action: () => setFitExtentTrigger((c) => c + 1) },
      {
        label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
        action: toggleTheme,
      },
    ],
    layers: [
      { label: "Show All Layers", action: () => toggleAllLayers(true) },
      { label: "Hide All Layers", action: () => toggleAllLayers(false), divider: true },
      { label: "Basemap: Streets", action: () => setActiveBaseMap("osm") },
      { label: "Basemap: Satellite", action: () => setActiveBaseMap("satellite") },
      { label: "Basemap: Terrain", action: () => setActiveBaseMap("terrain") },
    ],
    tools: [
      {
        label: "Measure Distance",
        action: () => {
          setMeasureMode("distance");
          setMeasurePoints([]);
          setIsMeasureWindowOpen(true);
        },
      },
      {
        label: "Measure Area",
        action: () => {
          setMeasureMode("area");
          setMeasurePoints([]);
          setIsMeasureWindowOpen(true);
        },
        divider: true,
      },
      {
        label: "On-Screen Measure Pad",
        action: () => setIsMeasureWindowOpen((p) => !p),
      },
      {
        label: "Stop Measuring",
        action: () => {
          setMeasureMode("none");
          setMeasurePoints([]);
        },
      },
    ],
    help: [{ label: "About District Pithoragarh GIS", action: () => setShowHelpDialog(true) }],
  };

  const desktopShortcuts = [
    {
      id: "console",
      label: "GIS Console",
      icon: Monitor,
      iconColor: "#a6caf0",
      onClick: () => setIsWindowMinimized(false),
    },
    {
      id: "layers",
      label: "Layer Tree",
      icon: FolderOpen,
      iconColor: "#f7d560",
      onClick: () => {
        setIsWindowMinimized(false);
        setIsSidebarCollapsed(false);
      },
    },
    {
      id: "basemaps",
      label: "Base Maps",
      icon: Globe,
      iconColor: "#6fe08d",
      onClick: () => requestSidebarSection("basemap"),
    },
    {
      id: "attributes",
      label: "Attribute Table",
      icon: Table,
      iconColor: "#f0f2f5",
      onClick: () => {
        setIsWindowMinimized(false);
        setIsTableCollapsed(false);
      },
    },
    {
      id: "measure",
      label: "Measure Pad",
      icon: Ruler,
      iconColor: "#ff9999",
      onClick: () => setIsMeasureWindowOpen(true),
    },
  ];

  const closeMenus = () => {
    if (openMenu) setOpenMenu(null);
    if (isStartMenuOpen) setIsStartMenuOpen(false);
  };

  return (
    <div
      className="win2k-desktop flex flex-col h-screen w-screen overflow-hidden text-[var(--gis-ink)] relative"
      onClick={closeMenus}
    >
      {/* Desktop Workspace Area (above the 28px Win2000 Taskbar) */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {/* Left-Edge Windows 2000 Desktop Shortcut Icons */}
        <div
          className="hidden sm:flex flex-col items-center gap-3 p-3 w-[88px] absolute top-0 left-0 z-0 select-none"
          aria-label="Desktop shortcuts"
        >
          {desktopShortcuts.map((sc) => {
            const Icon = sc.icon;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  sc.onClick();
                }}
                className="w-[72px] flex flex-col items-center gap-1 py-1 px-1 cursor-pointer hover:bg-[#0a246a]/45 focus:outline-none focus:bg-[#0a246a]/65"
                title={sc.label}
              >
                <div className="w-8 h-8 flex items-center justify-center drop-shadow-[1px_1px_0_rgba(0,0,0,0.65)]">
                  <Icon className="w-7 h-7" style={{ color: sc.iconColor }} strokeWidth={1.8} />
                </div>
                <span className="win2k-desktop-label text-[10px] leading-tight text-center">
                  {sc.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Windows 2000 MMC Console Window ("District Pithoragarh GIS") */}
        {!isWindowMinimized && (
          <div
            className={
              isWindowMaximized
                ? "absolute inset-0 flex flex-col win2k-window p-[3px] z-10"
                : "absolute top-3 left-3 sm:left-[92px] right-3 sm:right-6 bottom-3 flex flex-col win2k-window p-[3px] z-10"
            }
          >
            {/* Active Title Bar (Win2000 Deep Navy -> Sky Blue Gradient) */}
            <header className="gis-titlebar h-[22px] pl-1.5 pr-[2px] flex items-center justify-between gap-2 shrink-0 select-none">
              <div className="flex items-center gap-1.5 min-w-0">
                <Monitor className="w-3.5 h-3.5 text-[#a6caf0] shrink-0" />
                <span className="text-[11px] font-bold tracking-tight truncate">
                  District Pithoragarh GIS — [Code: 062]
                </span>
              </div>
              <div className="flex items-center gap-[2px] shrink-0">
                <button
                  type="button"
                  onClick={() => setIsWindowMinimized(true)}
                  className="gis-btn w-[16px] h-[14px] flex items-center justify-center"
                  title="Minimize"
                >
                  <Minus className="w-2.5 h-2.5" strokeWidth={3} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsWindowMaximized((p) => !p)}
                  className="gis-btn w-[16px] h-[14px] flex items-center justify-center"
                  title={isWindowMaximized ? "Restore Down" : "Maximize"}
                >
                  <Square className="w-2 h-2" strokeWidth={3} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsWindowMinimized(true)}
                  className="gis-btn w-[16px] h-[14px] flex items-center justify-center"
                  title="Hide to Taskbar"
                >
                  <X className="w-2.5 h-2.5" strokeWidth={3} />
                </button>
              </div>
            </header>

            {/* Menu Bar Strip (Action / View / Layers / Tools / Help) */}
            <div
              className="bg-[var(--gis-chrome)] border-b border-[var(--gis-shadow)] px-1 py-[1px] flex items-center justify-between gap-2 shrink-0 select-none relative z-[1500]"
              onClick={(e) => e.stopPropagation()}
            >
              <nav className="flex items-center gap-0.5 text-[11px]" aria-label="Application menu">
                {(["file", "edit", "view", "layers", "tools", "help"] as const).map((key) => (
                  <div key={key} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((prev) => (prev === key ? null : key))}
                      className={`px-2 py-[2px] capitalize cursor-pointer whitespace-nowrap ${
                        openMenu === key
                          ? "bg-[var(--gis-selection-bg)] text-[var(--gis-selection-ink)]"
                          : "hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-[var(--gis-ink)]"
                      }`}
                    >
                      {key}
                    </button>

                    {openMenu === key && (
                      <div className="win2k-window absolute left-0 top-full mt-[1px] min-w-[190px] py-[2px] px-[2px] z-[2000] bg-[var(--gis-chrome)]">
                        {menuDefinitions[key].map((item) => (
                          <div key={item.label}>
                            <button
                              type="button"
                              onClick={() => {
                                item.action();
                                setOpenMenu(null);
                              }}
                              className="w-full text-left px-3 py-1 text-[11px] text-[var(--gis-ink)] hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] cursor-pointer whitespace-nowrap"
                            >
                              {item.label}
                            </button>
                            {item.divider && <div className="gis-divider-h my-[2px] mx-1" />}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </nav>

              <span className="hidden md:inline text-[10px] font-mono tabular-nums text-[var(--gis-ink-muted)] pr-1.5">
                {isOffline ? "Offline Preview" : "Connected"} · {layers.length} layers ·{" "}
                {features.length.toLocaleString()} entities
              </span>
            </div>

            {/* Classic MMC Flat Icon Toolbar */}
            <div className="bg-[var(--gis-chrome)] border-t border-[var(--gis-highlight)] border-b border-[var(--gis-shadow)] px-1.5 py-[2px] flex items-center justify-between gap-2 shrink-0 select-none">
              <div className="flex items-center gap-0.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => fetchFeatures(true)}
                  disabled={loading}
                  className="win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap"
                  title="Sync Database"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#006e1a] ${loading ? "animate-spin" : ""}`}
                  />
                  <span className="hidden sm:inline">Sync</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetToExtent}
                  className="win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap"
                  title="Fit District Extent"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#0a246a]" />
                  <span className="hidden sm:inline">Extent</span>
                </button>

                <div className="gis-divider-v h-[18px] mx-1" />

                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed((p) => !p)}
                  className={`win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap ${
                    !isSidebarCollapsed ? "win2k-tool-btn-active" : ""
                  }`}
                  title="Toggle Layer Tree"
                >
                  <Layers className="w-3.5 h-3.5 text-[#8a4b00]" />
                  <span className="hidden md:inline">Tree</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsTableCollapsed((p) => !p)}
                  className={`win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap ${
                    !isTableCollapsed ? "win2k-tool-btn-active" : ""
                  }`}
                  title="Toggle Attribute Table"
                >
                  <Table className="w-3.5 h-3.5 text-[#0a246a]" />
                  <span className="hidden md:inline">Attributes</span>
                </button>

                <button
                  type="button"
                  onClick={() => requestSidebarSection("basemap")}
                  className="win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap"
                  title="Open Base Map Gallery"
                >
                  <Globe className="w-3.5 h-3.5 text-[#006e1a]" />
                  <span className="hidden lg:inline">Base Maps</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsMeasureWindowOpen((p) => !p)}
                  className={`win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap ${
                    isMeasureWindowOpen || measureMode !== "none" ? "win2k-tool-btn-active" : ""
                  }`}
                  title="Open Spatial Measure Pad"
                >
                  <Ruler className="w-3.5 h-3.5 text-[#a40000]" />
                  <span className="hidden lg:inline">Measure</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <ThemeToggle theme={theme} onToggle={toggleTheme} />
                <div className="gis-divider-v h-[18px] mx-0.5" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="win2k-tool-btn h-[24px] px-2 text-[11px] flex items-center gap-1 whitespace-nowrap"
                  title="Log Off"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#a40000]" />
                  <span className="hidden sm:inline">Log Off</span>
                </button>
              </div>
            </div>

            {/* MMC Split Workspace (Tree | Map | Attribute Table) */}
            <main className="flex-1 flex min-h-0 min-w-0 p-1 gap-1 bg-[var(--gis-chrome)] relative overflow-hidden">
              {loading ? (
                <div className="flex-1 gis-sunken flex items-center justify-center p-6">
                  <div className="win2k-window p-[3px] w-full max-w-sm">
                    <div className="gis-titlebar px-2 py-0.5 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      <span className="text-[11px] font-bold">Synchronizing Spatial Server</span>
                    </div>
                    <div className="p-4 bg-[var(--gis-chrome)] space-y-3">
                      <div className="flex items-center gap-3">
                        <Loader2 className="w-5 h-5 text-[var(--gis-link)] animate-spin shrink-0" />
                        <span className="text-[11px] text-[var(--gis-ink)] leading-snug">
                          Connecting to database and loading layers for{" "}
                          <strong>Pithoragarh</strong>...
                        </span>
                      </div>
                      <div className="gis-sunken h-4 p-[2px] flex gap-[2px] bg-[var(--gis-chrome)]">
                        <div className="w-1/4 h-full bg-[#0a246a] animate-pulse" />
                        <div className="w-1/4 h-full bg-[#0a246a] animate-pulse" />
                        <div className="w-1/4 h-full bg-[#0a246a] animate-pulse" />
                      </div>
                    </div>
                  </div>
                </div>
              ) : error ? (
                <div className="flex-1 gis-sunken flex items-center justify-center p-6">
                  <div className="win2k-window p-[3px] w-full max-w-md">
                    <div className="gis-titlebar px-2 py-0.5 flex items-center gap-1.5">
                      <ServerCrash className="w-3.5 h-3.5" />
                      <span className="text-[11px] font-bold">Database Connection Error</span>
                    </div>
                    <div className="p-4 bg-[var(--gis-chrome)] space-y-3">
                      <div className="win2k-tooltip p-2 text-[11px] font-mono text-[#a40000] break-words">
                        {error}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => fetchFeatures(true)}
                          className="gis-btn px-4 py-1 text-[11px] font-bold"
                        >
                          Retry Connection
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Left MMC Tree Pane */}
                  <Sidebar
                    layers={layers}
                    toggleLayer={toggleLayer}
                    updateLayerOpacity={updateLayerOpacity}
                    updateLayerColor={updateLayerColor}
                    activeBaseMap={activeBaseMap}
                    setBaseMap={setActiveBaseMap}
                    baseMaps={baseMaps}
                    onReset={handleResetToExtent}
                    totalFeatures={features.length}
                    isCollapsed={isSidebarCollapsed}
                    setIsCollapsed={(collapsed) => {
                      if (isAuthenticated) setIsSidebarCollapsed(collapsed);
                    }}
                    onZoomToLayer={setZoomToLayerName}
                    toggleAllLayers={toggleAllLayers}
                    measureMode={measureMode}
                    setMeasureMode={setMeasureMode}
                    measurePoints={measurePoints}
                    setMeasurePoints={setMeasurePoints}
                    isOffline={isOffline}
                    openSectionRequest={sidebarOpenRequest}
                    onOpenSymbology={(layerId) => setSymbologyLayerId(layerId)}
                  />

                  {/* Center Map Viewport */}
                  <MapComponent
                    features={features}
                    layers={layers}
                    activeBaseMap={activeBaseMap}
                    baseMaps={baseMaps}
                    selectedFeature={selectedFeature}
                    onFeatureSelect={setSelectedFeature}
                    hoveredFeature={hoveredFeature}
                    setHoveredFeature={setHoveredFeature}
                    isTableCollapsed={isTableCollapsed}
                    setIsTableCollapsed={(collapsed) => {
                      if (isAuthenticated) setIsTableCollapsed(collapsed);
                    }}
                    isSidebarCollapsed={isSidebarCollapsed}
                    measureMode={measureMode}
                    measurePoints={measurePoints}
                    setMeasurePoints={setMeasurePoints}
                    zoomToLayerName={zoomToLayerName}
                    clearZoomToLayer={() => setZoomToLayerName(null)}
                    toggleLayer={toggleLayer}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                    selectedKeyPlaceId={selectedKeyPlaceId}
                    onSelectKeyPlace={handleSelectKeyPlace}
                    fitExtentTrigger={fitExtentTrigger}
                  />

                  {/* Right MMC Detail List (Attribute Table) */}
                  <AttributeTable
                    features={features}
                    layers={layers}
                    selectedFeature={selectedFeature}
                    onFeatureSelect={setSelectedFeature}
                    isCollapsed={isTableCollapsed}
                    setIsCollapsed={(collapsed) => {
                      if (isAuthenticated) setIsTableCollapsed(collapsed);
                    }}
                    onRefresh={() => fetchFeatures(true)}
                    isOffline={isOffline}
                    selectedKeyPlaceId={selectedKeyPlaceId}
                    onSelectKeyPlace={handleSelectKeyPlace}
                  />
                </>
              )}
            </main>
          </div>
        )}

        {/* Floating Compact Spatial Measure Utility Window (On-Screen Keyboard Aesthetic) */}
        {isAuthenticated && isMeasureWindowOpen && (
          <div
            className="absolute bottom-3 right-3 w-[320px] max-w-[calc(100%-24px)] win2k-window p-[3px] z-[1800] select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gis-titlebar h-[20px] pl-1.5 pr-[2px] flex items-center justify-between">
              <span className="text-[11px] font-bold flex items-center gap-1.5 truncate">
                <Ruler className="w-3 h-3 text-[#a6caf0] shrink-0" />
                On-Screen Spatial Measure
              </span>
              <button
                type="button"
                onClick={() => setIsMeasureWindowOpen(false)}
                className="gis-btn w-[15px] h-[13px] flex items-center justify-center"
                title="Close Spatial Measure"
              >
                <X className="w-2.5 h-2.5" strokeWidth={3} />
              </button>
            </div>
            <div className="win2k-keypad p-2 space-y-1.5">
              <div className="win2k-tooltip px-2 py-1 flex items-center justify-between gap-2 text-[10px]">
                <span className="font-bold">
                  {measureMode === "none"
                    ? "Idle"
                    : measureMode === "distance"
                    ? "Line Mode"
                    : "Area Mode"}{" "}
                  · {measurePoints.length} pts
                </span>
                <span className="font-mono tabular-nums font-bold text-[#0a246a]">
                  {measureSummaryText}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode(measureMode === "distance" ? "none" : "distance");
                    setMeasurePoints([]);
                    setIsWindowMinimized(false);
                  }}
                  className={`gis-btn py-1.5 text-[10px] font-bold flex flex-col items-center gap-0.5 ${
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
                    setIsWindowMinimized(false);
                  }}
                  className={`gis-btn py-1.5 text-[10px] font-bold flex flex-col items-center gap-0.5 ${
                    measureMode === "area" ? "gis-btn-active text-[#0a246a]" : ""
                  }`}
                >
                  <Square className="w-3 h-3" />
                  <span>Area</span>
                </button>
                <button
                  type="button"
                  disabled={measurePoints.length === 0}
                  onClick={() => setMeasurePoints((prev) => prev.slice(0, -1))}
                  className="gis-btn py-1.5 text-[10px] font-bold flex flex-col items-center gap-0.5"
                >
                  <Undo className="w-3 h-3" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  disabled={measurePoints.length === 0}
                  onClick={() => setMeasurePoints([])}
                  className="gis-btn py-1.5 text-[10px] font-bold flex flex-col items-center gap-0.5 text-[#a40000]"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clr</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMeasureMode("none");
                    setMeasurePoints([]);
                  }}
                  className="gis-btn py-1.5 text-[10px] font-bold flex flex-col items-center gap-0.5"
                >
                  <X className="w-3 h-3" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Authentic Windows 2000 Start Menu */}
        {isStartMenuOpen && (
          <div
            className="absolute bottom-0 left-0 win2k-window p-[2px] flex z-[4500] select-none w-[240px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Iconic Vertical Black/Navy Side Banner */}
            <div className="win2k-start-banner w-[24px] shrink-0 flex items-end justify-center pb-2.5 overflow-hidden">
              <span className="text-[12px] tracking-wide whitespace-nowrap [writing-mode:vertical-rl] rotate-180">
                <strong className="font-bold">District GIS</strong>{" "}
                <span className="text-[#a6caf0]">2000</span>
              </span>
            </div>

            <div className="flex-1 bg-[var(--gis-chrome)] py-[2px] text-[11px]">
              <button
                type="button"
                onClick={() => {
                  fetchFeatures(true);
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-[#006e1a]" />
                <span>Sync Spatial Database</span>
              </button>

              <div className="gis-divider-h my-[2px] mx-1" />

              <button
                type="button"
                onClick={() => {
                  setIsWindowMinimized(false);
                  setIsSidebarCollapsed(false);
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[#d4a017]" />
                  <span>Layers Tree</span>
                </span>
                <ChevronRight className="w-3 h-3 opacity-70" />
              </button>

              <button
                type="button"
                onClick={() => {
                  requestSidebarSection("basemap");
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#006e1a]" />
                  <span>Base Map Gallery</span>
                </span>
                <ChevronRight className="w-3 h-3 opacity-70" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWindowMinimized(false);
                  setIsTableCollapsed(false);
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <Table className="w-4 h-4 text-[#0a246a]" />
                <span>Attribute Table</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMeasureWindowOpen(true);
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <Ruler className="w-4 h-4 text-[#a40000]" />
                <span>On-Screen Measure Pad</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleResetToExtent();
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#0a246a]" />
                <span>Fit District Extent</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4 text-amber-500" />
                ) : (
                  <Moon className="w-4 h-4 text-[#0a246a]" />
                )}
                <span>{theme === "dark" ? "Light Classic Theme" : "Dark Classic Theme"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowHelpDialog(true);
                  setIsStartMenuOpen(false);
                }}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-[#6b21a8]" />
                <span>Help &amp; About</span>
              </button>

              <div className="gis-divider-h my-[2px] mx-1" />

              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] text-left cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-[#a40000]" />
                <span>Log Off...</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Windows 2000 Taskbar */}
      <footer
        className="h-[28px] shrink-0 bg-[var(--gis-chrome)] border-t border-[var(--gis-highlight)] shadow-[inset_0_1px_0_var(--gis-chrome-light)] px-[3px] flex items-center gap-1 select-none z-[4000]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Start Button */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setIsStartMenuOpen((p) => !p);
          }}
          className={`gis-btn h-[22px] px-2 flex items-center gap-1.5 text-[11px] font-bold shrink-0 ${
            isStartMenuOpen ? "gis-btn-active" : ""
          }`}
        >
          <span className="grid grid-cols-2 gap-[1px] w-[11px] h-[11px] shrink-0">
            <span className="bg-[#dc2626]" />
            <span className="bg-[#16a34a]" />
            <span className="bg-[#2563eb]" />
            <span className="bg-[#eab308]" />
          </span>
          <span>Start</span>
        </button>

        <div className="gis-divider-v h-[18px] mx-0.5 shrink-0" />

        {/* Quick Launch Strip */}
        <div className="hidden sm:flex items-center gap-[2px] shrink-0">
          <button
            type="button"
            onClick={handleResetToExtent}
            className="win2k-tool-btn w-[22px] h-[22px] flex items-center justify-center"
            title="Fit District Extent"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#0a246a]" />
          </button>
          <button
            type="button"
            onClick={() => requestSidebarSection("basemap")}
            className="win2k-tool-btn w-[22px] h-[22px] flex items-center justify-center"
            title="Base Map Gallery"
          >
            <Globe className="w-3.5 h-3.5 text-[#006e1a]" />
          </button>
          <button
            type="button"
            onClick={() => setIsMeasureWindowOpen((p) => !p)}
            className="win2k-tool-btn w-[22px] h-[22px] flex items-center justify-center"
            title="On-Screen Spatial Measure"
          >
            <Ruler className="w-3.5 h-3.5 text-[#a40000]" />
          </button>
        </div>

        <div className="hidden sm:block gis-divider-v h-[18px] mx-0.5 shrink-0" />

        {/* Running Taskbar Window Buttons */}
        <div className="flex-1 flex items-center gap-1 min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => setIsWindowMinimized((p) => !p)}
            className={`h-[22px] px-2.5 text-[11px] flex items-center gap-1.5 min-w-0 max-w-[195px] truncate cursor-pointer ${
              !isWindowMinimized && !isMeasureWindowOpen ? "win2k-task-active" : "gis-btn"
            }`}
          >
            <Monitor className="w-3.5 h-3.5 text-[#0a246a] shrink-0" />
            <span className="truncate">District Pithoragarh GIS</span>
          </button>

          {isMeasureWindowOpen && (
            <button
              type="button"
              onClick={() => setIsMeasureWindowOpen((p) => !p)}
              className="win2k-task-active h-[22px] px-2.5 text-[11px] flex items-center gap-1.5 min-w-0 max-w-[175px] truncate cursor-pointer"
            >
              <Ruler className="w-3.5 h-3.5 text-[#a40000] shrink-0" />
              <span className="truncate">On-Screen Measure</span>
            </button>
          )}
          {activeSymbologyLayer && (
            <button
              type="button"
              onClick={() => setSymbologyLayerId(null)}
              className="win2k-task-active h-[22px] px-2.5 text-[11px] flex items-center gap-1.5 min-w-0 max-w-[175px] truncate cursor-pointer"
              title="Close Symbology"
            >
              <Palette className="w-3.5 h-3.5 text-[#0a246a] shrink-0" />
              <span className="truncate">Symbology</span>
            </button>
          )}
        </div>

        {/* Classic Sunken System Tray */}
        <div className="win2k-tray h-[22px] px-2 flex items-center gap-2 shrink-0 text-[10px]">
          <button
            type="button"
            onClick={toggleTheme}
            className="cursor-pointer flex items-center"
            title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {theme === "dark" ? (
              <Sun className="w-3 h-3 text-amber-400" />
            ) : (
              <Moon className="w-3 h-3 text-[#0a246a]" />
            )}
          </button>
          <span
            className="w-2.5 h-2.5 inline-block shrink-0 border border-black/30"
            title={isOffline ? "Offline Preview" : "Connected to Geo Spatial Server"}
            style={{
              backgroundColor: isOffline ? "var(--gis-status-warn)" : "var(--gis-status-ok)",
            }}
          />
          <span className="font-mono tabular-nums text-[var(--gis-ink)] whitespace-nowrap">
            {clockText}
          </span>
        </div>
      </footer>

      {/* Help / About Dialog */}
      {showHelpDialog && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4 bg-black/30">
          <div className="win2k-window p-[3px] w-full max-w-sm">
            <div className="gis-titlebar h-[22px] px-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                About District Pithoragarh GIS
              </span>
              <button
                type="button"
                onClick={() => setShowHelpDialog(false)}
                className="gis-btn w-[16px] h-[14px] flex items-center justify-center"
              >
                <X className="w-2.5 h-2.5" strokeWidth={3} />
              </button>
            </div>
            <div className="p-4 bg-[var(--gis-chrome)] space-y-3 text-[11px] text-[var(--gis-ink)]">
              <p className="leading-snug">
                Interactive GIS workspace for planners and administrators covering{" "}
                <strong>District Pithoragarh (Code 062)</strong>, Uttarakhand (State Code 05).
              </p>
              <div className="win2k-tooltip p-2 space-y-1 text-[10px] font-mono tabular-nums">
                <div>Layers Loaded: {layers.length}</div>
                <div>Features Loaded: {features.length.toLocaleString()}</div>
                <div>Database Status: {isOffline ? "Offline Preview" : "Connected"}</div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowHelpDialog(false)}
                  className="gis-btn min-w-[72px] px-4 py-1 text-[11px] font-bold"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Symbology Window */}
      {isAuthenticated && activeSymbologyLayer && (
        <SymbologyWindow
          layer={activeSymbologyLayer}
          defaultStyle={activeSymbologyDefaultStyle}
          onApply={handleApplySymbology}
          onClose={() => setSymbologyLayerId(null)}
        />
      )}

      {/* Login Dialog Overlay */}
      {!isAuthenticated && (
        <Login
          onLoginSuccess={handleLoginSuccess}
          districtName="Pithoragarh"
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}
    </div>
  );
}
