import { useState, useMemo, useEffect } from "react";
import { GisFeature, LayerConfig } from "../types";
import { KEY_PLACES, KeyPlace } from "../constants/keyPlaces";
import {
  Search,
  ChevronDown,
  ChevronUp,
  X,
  Table,
  Globe,
  PanelRightOpen,
  MapPin,
} from "lucide-react";

interface AttributeTableProps {
  features: GisFeature[];
  layers: LayerConfig[];
  selectedFeature: GisFeature | null;
  onFeatureSelect: (feature: GisFeature | null) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  onRefresh?: () => void;
  disabled?: boolean;
  isOffline?: boolean;
  selectedKeyPlaceId?: string | null;
  onSelectKeyPlace?: (place: KeyPlace) => void;
}

const MIN_VISUAL_ROWS = 18;

export default function AttributeTable({
  features,
  layers,
  selectedFeature,
  onFeatureSelect,
  isCollapsed,
  setIsCollapsed,
  disabled = false,
  isOffline = false,
  selectedKeyPlaceId,
  onSelectKeyPlace,
}: AttributeTableProps) {
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedLayerName, setSelectedLayerName] = useState<string | null>(null);

  const activeLayerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    features.forEach((f) => {
      const name = f.properties.layer || f.properties.Layer || f.properties.LAYER;
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    });
    return counts;
  }, [features]);

  const activeLayersWithData = useMemo(() => {
    return layers.filter((layer) => layer.visible && (activeLayerCounts.get(layer.name) || 0) > 0);
  }, [layers, activeLayerCounts]);

  useEffect(() => {
    if (!selectedFeature) return;
    const featLayerName =
      selectedFeature.properties.layer ||
      selectedFeature.properties.Layer ||
      selectedFeature.properties.LAYER;
    if (featLayerName) setSelectedLayerName(featLayerName);
  }, [selectedFeature]);

  useEffect(() => {
    if (selectedLayerName && !activeLayersWithData.some((l) => l.name === selectedLayerName)) {
      setSelectedLayerName(activeLayersWithData[0]?.name ?? null);
    }
  }, [activeLayersWithData, selectedLayerName]);

  const currentLayer = useMemo(() => {
    if (activeLayersWithData.length === 0) return null;
    if (selectedLayerName) {
      const matched = activeLayersWithData.find((l) => l.name === selectedLayerName);
      if (matched) return matched;
    }
    return activeLayersWithData[0];
  }, [activeLayersWithData, selectedLayerName]);

  const layerFeatures = useMemo(() => {
    if (!currentLayer) return [];
    return features.filter(
      (f) =>
        f.properties.layer === currentLayer.name ||
        f.properties.Layer === currentLayer.name ||
        f.properties.LAYER === currentLayer.name
    );
  }, [features, currentLayer]);

  const columnKeys = useMemo(() => {
    if (layerFeatures.length === 0) return [];
    const keysSet = new Set<string>();
    layerFeatures.slice(0, 15).forEach((feat) => {
      Object.keys(feat.properties).forEach((k) => {
        if (
          ![
            "_id",
            "id",
            "type",
            "geometry",
            "layer",
            "Layer",
            "LAYER",
            "geom_type",
            "coordinates",
            "FeatureCollection",
          ].includes(k)
        ) {
          keysSet.add(k);
        }
      });
    });

    const keys = Array.from(keysSet);
    const primaryKeys = [
      "name",
      "Name",
      "village_name",
      "Village_Name",
      "district",
      "District",
      "state",
      "State",
      "district_code",
      "No_HH",
      "TOT_P",
      "Population",
    ];
    keys.sort((a, b) => {
      const idxA = primaryKeys.findIndex((k) => k.toLowerCase() === a.toLowerCase());
      const idxB = primaryKeys.findIndex((k) => k.toLowerCase() === b.toLowerCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
    return keys;
  }, [layerFeatures]);

  const filteredFeatures = useMemo(() => {
    if (!searchTerm.trim()) return layerFeatures;
    const term = searchTerm.toLowerCase();
    return layerFeatures.filter((f) =>
      Object.values(f.properties).some((val) => {
        if (typeof val === "string") return val.toLowerCase().includes(term);
        if (typeof val === "number") return val.toString().includes(term);
        return false;
      })
    );
  }, [layerFeatures, searchTerm]);

  const filteredKeyPlaces = useMemo(() => {
    if (!searchTerm.trim()) return KEY_PLACES;
    const term = searchTerm.toLowerCase();
    return KEY_PLACES.filter(
      (p) => p.name.toLowerCase().includes(term) || p.tehsil.toLowerCase().includes(term)
    );
  }, [searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [currentLayer?.id, searchTerm]);

  const paginatedFeatures = useMemo(() => {
    const startIndex = (currentPage - 1) * 50;
    return filteredFeatures.slice(startIndex, startIndex + 50);
  }, [filteredFeatures, currentPage]);

  const totalCount = currentLayer ? layerFeatures.length : KEY_PLACES.length;
  const filteredCount = currentLayer ? filteredFeatures.length : filteredKeyPlaces.length;
  const selectedCount = currentLayer
    ? selectedFeature &&
      (selectedFeature.properties.layer ||
        selectedFeature.properties.Layer ||
        selectedFeature.properties.LAYER) === currentLayer.name
      ? 1
      : 0
    : selectedKeyPlaceId
    ? 1
    : 0;

  const renderedRowCount = currentLayer ? paginatedFeatures.length : filteredKeyPlaces.length;
  const fillerCount = Math.max(0, MIN_VISUAL_ROWS - renderedRowCount);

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
          title="Open Attribute Table"
        >
          <PanelRightOpen className="w-3 h-3" />
        </button>
        <span className="text-[10px] font-bold tracking-wide text-[var(--gis-ink)] [writing-mode:vertical-rl]">
          Attributes
        </span>
      </aside>
    );
  }

  return (
    <aside
      className={`relative z-10 w-[346px] shrink-0 flex flex-col h-full min-h-0 select-none ${
        disabled ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {/* Classic Win2000 MMC Detail Pane Header Bar */}
      <div className="flex items-end justify-between px-[2px] pt-[2px] shrink-0">
        <div className="flex items-end gap-[2px] min-w-0">
          <div className="bg-[var(--gis-chrome)] border-t border-l border-[var(--gis-highlight)] border-r border-r-[var(--gis-shadow-dark)] px-2.5 py-[2px] text-[11px] font-normal text-[var(--gis-ink)] flex items-center gap-1.5 relative top-[1px] z-10 truncate">
            <Table className="w-3 h-3 text-[#0a246a] dark:text-[#8bb4f8] shrink-0" />
            <span className="truncate">Attribute Table</span>
          </div>
          <div className="px-2 py-[2px] text-[10px] text-[var(--gis-ink-muted)] font-mono tabular-nums whitespace-nowrap">
            {totalCount} · {filteredCount} shown · {selectedCount} sel
          </div>
        </div>
        <div className="flex items-center gap-[2px] pb-[2px] shrink-0">
          <button
            type="button"
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className="win2k-tool-btn w-[18px] h-[18px] flex items-center justify-center"
            title={isFilterOpen ? "Hide search filter" : "Show search filter"}
          >
            {isFilterOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="win2k-tool-btn w-[18px] h-[18px] flex items-center justify-center"
            title="Collapse Attribute Table"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Sunken List Frame */}
      <div className="flex-1 min-h-0 flex flex-col gis-sunken bg-[var(--gis-well)] overflow-hidden">
        {/* Optional Filter Bar */}
        {isFilterOpen && (
          <div className="p-1.5 bg-[var(--gis-chrome)] border-b border-[var(--gis-shadow)] shrink-0">
            <div className="relative flex items-center">
              <Search className="w-3 h-3 text-[var(--gis-ink-muted)] absolute left-2 pointer-events-none" />
              <input
                type="text"
                placeholder={currentLayer ? `Search in ${currentLayer.name}...` : "Filter towns..."}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full gis-sunken pl-6 pr-2 py-0.5 text-[11px] text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Active Layer Switcher Strip */}
        <div className="px-1.5 py-1 bg-[var(--gis-chrome)] border-b border-[var(--gis-shadow)] flex flex-wrap items-center gap-1 shrink-0">
          {currentLayer ? (
            activeLayersWithData.map((layer) => {
              const isSelected = currentLayer.id === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedLayerName(layer.name)}
                  className={`gis-btn px-2 py-[1px] text-[10px] flex items-center gap-1 max-w-[160px] ${
                    isSelected ? "gis-btn-active font-bold text-[var(--gis-link)]" : ""
                  }`}
                >
                  <span className="truncate">{layer.name}</span>
                </button>
              );
            })
          ) : (
            <div className="gis-btn-active px-2 py-[1px] text-[10px] font-bold text-[var(--gis-ink)]">
              District_Towns
            </div>
          )}
        </div>

        {/* Classic Win2000 ListView Spreadsheet Table (matching Volume / Layout / Type / File System) */}
        <div className="flex-1 min-h-0 overflow-auto gis-scroll bg-[var(--gis-well)]">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="gis-raised py-[3px] px-2 text-center font-normal text-[11px] text-[var(--gis-ink)] w-8 whitespace-nowrap">
                  #
                </th>
                <th className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)] w-[66px] whitespace-nowrap">
                  Locate
                </th>
                {currentLayer ? (
                  columnKeys.map((key) => (
                    <th
                      key={key}
                      className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)] whitespace-nowrap"
                    >
                      {key}
                    </th>
                  ))
                ) : (
                  <>
                    <th className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)]">
                      Name
                    </th>
                    <th className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)]">
                      District
                    </th>
                    <th className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)]">
                      State
                    </th>
                    <th className="gis-raised py-[3px] px-2 font-normal text-[11px] text-[var(--gis-ink)] whitespace-nowrap">
                      Code
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {currentLayer
                ? paginatedFeatures.map((feat, itemIndex) => {
                    const index = (currentPage - 1) * 50 + itemIndex;
                    const isSelected = selectedFeature?.id === feat.id;
                    return (
                      <tr
                        key={feat.id}
                        onClick={() => onFeatureSelect(feat)}
                        className={`h-[22px] cursor-pointer ${
                          isSelected
                            ? "bg-[var(--gis-selection-bg)] text-[var(--gis-selection-ink)]"
                            : "bg-[var(--gis-well)] text-[var(--gis-ink)] hover:bg-[var(--gis-row-hover)]"
                        }`}
                      >
                        <td className="px-2 text-center font-mono tabular-nums text-[10px] border-r border-b border-[var(--gis-grid)]">
                          {index + 1}
                        </td>
                        <td className="px-1 border-r border-b border-[var(--gis-grid)]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFeatureSelect(feat);
                            }}
                            className="gis-btn px-1.5 py-[0px] text-[10px] flex items-center gap-0.5 text-[var(--gis-ink)]"
                          >
                            <MapPin className="w-2.5 h-2.5" />
                            <span>Zoom</span>
                          </button>
                        </td>
                        {columnKeys.map((k) => {
                          const val = feat.properties[k];
                          return (
                            <td
                              key={k}
                              className="px-2 border-r border-b border-[var(--gis-grid)] whitespace-nowrap max-w-[130px] truncate"
                              title={String(val ?? "")}
                            >
                              {val !== undefined && val !== null
                                ? typeof val === "number"
                                  ? Number.isInteger(val)
                                    ? val
                                    : val.toFixed(4)
                                  : String(val)
                                : "-"}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                : filteredKeyPlaces.map((place) => {
                    const isSelected = selectedKeyPlaceId === place.id;
                    return (
                      <tr
                        key={place.id}
                        onClick={() => onSelectKeyPlace?.(place)}
                        className={`h-[22px] cursor-pointer ${
                          isSelected
                            ? "bg-[var(--gis-selection-bg)] text-[var(--gis-selection-ink)]"
                            : "bg-[var(--gis-well)] text-[var(--gis-ink)] hover:bg-[var(--gis-row-hover)]"
                        }`}
                      >
                        <td className="px-2 text-center font-mono tabular-nums text-[10px] border-r border-b border-[var(--gis-grid)]">
                          {place.rank}
                        </td>
                        <td className="px-1 border-r border-b border-[var(--gis-grid)]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectKeyPlace?.(place);
                            }}
                            className="gis-btn px-1.5 py-[0px] text-[10px] flex items-center gap-0.5 text-[var(--gis-ink)]"
                          >
                            <MapPin className="w-2.5 h-2.5" />
                            <span>Zoom</span>
                          </button>
                        </td>
                        <td className="px-2 border-r border-b border-[var(--gis-grid)] whitespace-nowrap">
                          {place.name}
                        </td>
                        <td className="px-2 border-r border-b border-[var(--gis-grid)] whitespace-nowrap">
                          Pithoragarh
                        </td>
                        <td className="px-2 border-r border-b border-[var(--gis-grid)] font-mono tabular-nums">
                          05
                        </td>
                        <td className="px-2 border-b border-[var(--gis-grid)] font-mono tabular-nums">
                          062
                        </td>
                      </tr>
                    );
                  })}

              {/* Classic trailing blank list rows */}
              {Array.from({ length: fillerCount }).map((_, idx) => (
                <tr key={`empty-${idx}`} className="h-[22px] bg-[var(--gis-well)]">
                  <td className="border-r border-b border-[var(--gis-grid)]" />
                  <td className="border-r border-b border-[var(--gis-grid)]" />
                  {currentLayer ? (
                    columnKeys.map((k) => (
                      <td key={k} className="border-r border-b border-[var(--gis-grid)]" />
                    ))
                  ) : (
                    <>
                      <td className="border-r border-b border-[var(--gis-grid)]" />
                      <td className="border-r border-b border-[var(--gis-grid)]" />
                      <td className="border-r border-b border-[var(--gis-grid)]" />
                      <td className="border-b border-[var(--gis-grid)]" />
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {currentLayer && filteredFeatures.length > 50 && (
          <div className="px-2 py-1 bg-[var(--gis-chrome)] border-t border-[var(--gis-shadow)] flex items-center justify-between text-[10px] shrink-0">
            <span className="font-mono tabular-nums text-[var(--gis-ink-muted)]">
              {(currentPage - 1) * 50 + 1}–{Math.min(currentPage * 50, filteredFeatures.length)} of{" "}
              {filteredFeatures.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="gis-btn px-2 py-[1px] text-[10px]"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={currentPage >= Math.ceil(filteredFeatures.length / 50)}
                onClick={() =>
                  setCurrentPage((p) => Math.min(Math.ceil(filteredFeatures.length / 50), p + 1))
                }
                className="gis-btn px-2 py-[1px] text-[10px]"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sunken Status Strip */}
      <div className="pt-[2px] flex gap-[2px] shrink-0 text-[10px]">
        <div className="win2k-tray flex-1 px-1.5 py-[2px] flex items-center gap-1 min-w-0">
          <Globe className="w-3 h-3 text-[#0a246a] dark:text-[#8bb4f8] shrink-0" />
          <span className="truncate">Geo Spatial Server</span>
        </div>
        <div className="win2k-tray px-2 py-[2px] flex items-center gap-1 shrink-0 font-bold">
          <span
            style={{
              color: isOffline ? "var(--gis-status-warn)" : "var(--gis-status-ok)",
            }}
          >
            {isOffline ? "Offline" : "Connected"}
          </span>
        </div>
      </div>
    </aside>
  );
}
