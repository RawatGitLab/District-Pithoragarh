import { useEffect, useState, useMemo, useRef } from "react";
import { GisFeature, LayerConfig, BaseMap } from "./types";
import { KeyPlace } from "./constants/keyPlaces";
import Sidebar, { isAdministrativeLayer } from "./components/Sidebar";
import MapComponent from "./components/MapComponent";
import AttributeTable from "./components/AttributeTable";
import ThemeToggle from "./components/ThemeToggle";
import Login from "./components/Login";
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

  // Docked Panes & Menus
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isTableCollapsed, setIsTableCollapsed] = useState<boolean>(false);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [showHelpDialog, setShowHelpDialog] = useState<boolean>(false);
  const [fitExtentTrigger, setFitExtentTrigger] = useState<number>(0);

  // Map & Interaction State
  const [activeBaseMap, setActiveBaseMap] = useState<string>("osm");
  const activeBaseMapRef = useRef<string>(activeBaseMap);
  const customColoredLayerIdsRef = useRef<Set<string>>(new Set());
  const defaultAdminColorsRef = useRef<Record<string, { color: string; fillColor: string }>>({});
  const [selectedFeature, setSelectedFeature] = useState<GisFeature | null>(null);
  const [hoveredFeature, setHoveredFeature] = useState<GisFeature | null>(null);
  const [zoomToLayerName, setZoomToLayerName] = useState<string | null>(null);
  const [selectedKeyPlaceId, setSelectedKeyPlaceId] = useState<string | null>(null);

  // Measurement State
  const [measureMode, setMeasureMode] = useState<"none" | "distance" | "area">("none");
  const [measurePoints, setMeasurePoints] = useState<{ lat: number; lng: number }[]>([]);

  // Theme State (Default Light)
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const handleLoginSuccess = () => {
    sessionStorage.setItem("geoportal_auth", "true");
    setIsAuthenticated(true);
    setIsSidebarCollapsed(false);
    setIsTableCollapsed(false);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("geoportal_auth");
    setIsAuthenticated(false);
    setOpenMenu(null);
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
        weight,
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

  const handleResetToExtent = () => {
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

  const menuDefinitions: Record<Exclude<OpenMenu, null>, Array<{ label: string; action: () => void; divider?: boolean }>> = {
    file: [
      { label: "Sync Database", action: () => fetchFeatures(true) },
      { label: "Reset District Extent", action: handleResetToExtent, divider: true },
      { label: "Logout", action: handleLogout },
    ],
    edit: [
      { label: "Clear Selection", action: () => { setSelectedFeature(null); setSelectedKeyPlaceId(null); } },
      { label: "Clear Measurements", action: () => { setMeasureMode("none"); setMeasurePoints([]); } },
    ],
    view: [
      { label: isSidebarCollapsed ? "Show Layers Pane" : "Hide Layers Pane", action: () => setIsSidebarCollapsed((p) => !p) },
      { label: isTableCollapsed ? "Show Attribute Table" : "Hide Attribute Table", action: () => setIsTableCollapsed((p) => !p), divider: true },
      { label: "Fit District Extent", action: () => setFitExtentTrigger((c) => c + 1) },
      { label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme", action: toggleTheme },
    ],
    layers: [
      { label: "Show All Layers", action: () => toggleAllLayers(true) },
      { label: "Hide All Layers", action: () => toggleAllLayers(false), divider: true },
      { label: "Basemap: OpenStreetMap", action: () => setActiveBaseMap("osm") },
      { label: "Basemap: Esri Satellite", action: () => setActiveBaseMap("satellite") },
      { label: "Basemap: Esri Terrain", action: () => setActiveBaseMap("terrain") },
    ],
    tools: [
      { label: "Measure Distance", action: () => { setMeasureMode("distance"); setMeasurePoints([]); } },
      { label: "Measure Area", action: () => { setMeasureMode("area"); setMeasurePoints([]); }, divider: true },
      { label: "Stop Measuring", action: () => { setMeasureMode("none"); setMeasurePoints([]); } },
    ],
    help: [
      { label: "About District Pithoragarh GIS", action: () => setShowHelpDialog(true) },
    ],
  };

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--gis-chrome)] text-[var(--gis-ink)]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Top Classic Steel-Blue Title Bar */}
      <header className="gis-titlebar h-[28px] px-2.5 flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold tracking-tight truncate">
            GEOGRAPHY FOR DISTRICT PLANNERS/ADMINISTRATORS - District Pithoragarh [Code: 062]
          </span>
          <span className="hidden sm:inline-block text-[10px] font-semibold bg-white/15 border border-white/30 px-1.5 py-[0.5px] rounded-[2px] whitespace-nowrap">
            {isOffline ? "Offline Preview" : "Geo Server"}
          </span>
        </div>
      </header>

      {/* Menu Bar + Raised Action Toolbar Strip */}
      <div
        className="bg-[var(--gis-chrome)] border-b border-[var(--gis-border)] px-2 py-1 flex items-center justify-between gap-2 shrink-0 select-none relative z-[1500]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Classic Menus */}
        <nav className="flex items-center gap-0.5 text-[11px]" aria-label="Application menu">
          {(["file", "edit", "view", "layers", "tools", "help"] as const).map((key) => (
            <div key={key} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === key ? null : key))}
                className={`px-2 py-1 rounded-[2px] capitalize cursor-pointer whitespace-nowrap ${
                  openMenu === key
                    ? "bg-[var(--gis-menu-hover)] text-[var(--gis-menu-hover-ink)] font-semibold"
                    : "hover:bg-[var(--gis-chrome-light)] text-[var(--gis-ink)]"
                }`}
              >
                {key}
              </button>

              {openMenu === key && (
                <div className="gis-panel absolute left-0 top-full mt-[1px] min-w-[185px] py-1 z-[2000] shadow-md bg-[var(--gis-chrome-light)]">
                  {menuDefinitions[key].map((item) => (
                    <div key={item.label}>
                      <button
                        type="button"
                        onClick={() => {
                          item.action();
                          setOpenMenu(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-[11px] text-[var(--gis-ink)] hover:bg-[var(--gis-menu-hover)] hover:text-[var(--gis-menu-hover-ink)] cursor-pointer whitespace-nowrap"
                      >
                        {item.label}
                      </button>
                      {item.divider && <div className="gis-divider-h my-1 mx-1.5" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* Right Classic Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />

          <button
            type="button"
            onClick={() => fetchFeatures(true)}
            disabled={loading}
            className="gis-btn h-[26px] px-2.5 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Reload GIS layers from database"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#1c4e8a] dark:text-blue-400 ${
                loading ? "animate-spin" : ""
              }`}
            />
            <span className="hidden sm:inline">Sync Database</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((p) => !p)}
            className="gis-btn h-[26px] px-2.5 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Toggle Layers pane"
          >
            <Layers className="w-3.5 h-3.5 text-[#b45309] dark:text-amber-400" />
            <span className="hidden md:inline">
              Layers: <strong className="font-mono tabular-nums">{layers.length}</strong>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsTableCollapsed((p) => !p)}
            className="gis-btn h-[26px] px-2.5 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Toggle Attribute Table pane"
          >
            <Table className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300" />
            <span className="hidden md:inline">
              Entities:{" "}
              <strong className="font-mono tabular-nums">{features.length.toLocaleString()}</strong>
            </span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="gis-btn h-[26px] px-2.5 text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Sign out of Geoportal"
          >
            <LogOut className="w-3.5 h-3.5 text-[#b91c1c] dark:text-rose-400" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Main Docked 3-Pane GIS Workspace */}
      <main className="flex-1 flex min-h-0 min-w-0 p-1 gap-1 relative overflow-hidden">
        {loading ? (
          <div className="flex-1 gis-sunken flex items-center justify-center p-6">
            <div className="gis-panel p-[2px] w-full max-w-sm shadow-md">
              <div className="gis-titlebar px-2.5 py-1 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold">Synchronizing Spatial Server</span>
              </div>
              <div className="p-4 bg-[var(--gis-chrome)] space-y-3">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-[var(--gis-link)] animate-spin shrink-0" />
                  <span className="text-[11px] text-[var(--gis-ink)] leading-snug">
                    Connecting to database and loading layers for <strong>Pithoragarh</strong>...
                  </span>
                </div>
                <div className="gis-sunken h-3.5 p-[2px] flex gap-[2px]">
                  <div className="w-1/3 h-full bg-[var(--gis-title-mid)] animate-pulse" />
                  <div className="w-1/3 h-full bg-[var(--gis-title-mid)] animate-pulse" />
                </div>
              </div>
            </div>
          </div>
        ) : error ? (
          <div className="flex-1 gis-sunken flex items-center justify-center p-6">
            <div className="gis-panel p-[2px] w-full max-w-md shadow-md">
              <div className="gis-titlebar px-2.5 py-1 flex items-center gap-1.5">
                <ServerCrash className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold">Database Connection Error</span>
              </div>
              <div className="p-4 bg-[var(--gis-chrome)] space-y-3">
                <div className="gis-sunken p-2 text-[11px] font-mono text-[var(--gis-status-err)] break-words">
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
            {/* Docked Left Pane */}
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
              isCollapsed={!isAuthenticated || isSidebarCollapsed}
              setIsCollapsed={(collapsed) => {
                if (isAuthenticated) setIsSidebarCollapsed(collapsed);
              }}
              onZoomToLayer={setZoomToLayerName}
              toggleAllLayers={toggleAllLayers}
              measureMode={measureMode}
              setMeasureMode={setMeasureMode}
              measurePoints={measurePoints}
              setMeasurePoints={setMeasurePoints}
              disabled={!isAuthenticated}
              isOffline={isOffline}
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
              isTableCollapsed={!isAuthenticated || isTableCollapsed}
              setIsTableCollapsed={(collapsed) => {
                if (isAuthenticated) setIsTableCollapsed(collapsed);
              }}
              isSidebarCollapsed={!isAuthenticated || isSidebarCollapsed}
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

            {/* Docked Right Pane */}
            <AttributeTable
              features={features}
              layers={layers}
              selectedFeature={selectedFeature}
              onFeatureSelect={setSelectedFeature}
              isCollapsed={!isAuthenticated || isTableCollapsed}
              setIsCollapsed={(collapsed) => {
                if (isAuthenticated) setIsTableCollapsed(collapsed);
              }}
              onRefresh={() => fetchFeatures(true)}
              disabled={!isAuthenticated}
              isOffline={isOffline}
              selectedKeyPlaceId={selectedKeyPlaceId}
              onSelectKeyPlace={handleSelectKeyPlace}
            />
          </>
        )}
      </main>

      {/* Help / About Dialog */}
      {showHelpDialog && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4 bg-black/30">
          <div className="gis-panel p-[2px] w-full max-w-sm shadow-xl">
            <div className="gis-titlebar px-2.5 py-1 flex items-center justify-between">
              <span className="text-[11px] font-bold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                About District Pithoragarh GIS
              </span>
              <button
                type="button"
                onClick={() => setShowHelpDialog(false)}
                className="gis-btn w-4 h-4 flex items-center justify-center"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
            <div className="p-4 bg-[var(--gis-chrome)] space-y-3 text-[11px] text-[var(--gis-ink)]">
              <p className="leading-snug">
                Interactive GIS workspace for planners and administrators covering{" "}
                <strong>District Pithoragarh (Code 062)</strong>, Uttarakhand (State Code 05).
              </p>
              <div className="gis-sunken p-2 space-y-1 text-[10px] font-mono tabular-nums">
                <div>Layers Loaded: {layers.length}</div>
                <div>Features Loaded: {features.length.toLocaleString()}</div>
                <div>Database Status: {isOffline ? "Offline Preview" : "Connected"}</div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowHelpDialog(false)}
                  className="gis-btn px-4 py-1 text-[11px] font-bold"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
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
