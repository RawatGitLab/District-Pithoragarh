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
  Layers,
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
        className={`w-[30px] shrink-0 gis-panel flex flex-col items-center py-2 gap-3 select-none ${
          disabled ? "opacity-50 pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => !disabled && setIsCollapsed(false)}
          className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
          title="Open Attribute Table"
        >
          <PanelRightOpen className="w-3.5 h-3.5" />
        </button>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[var(--gis-ink-muted)] [writing-mode:vertical-rl]">
          Attribute Table
        </span>
      </aside>
    );
  }

  return (
    <aside
      className={`w-[350px] shrink-0 gis-panel flex flex-col h-full min-h-0 select-none ${
        disabled ? "opacity-50 pointer-events-none" : ""
      }`}
    >
      {/* Pane Header */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Table className="w-4 h-4 text-[var(--gis-ink)] shrink-0" strokeWidth={1.8} />
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-[var(--gis-ink)] truncate leading-tight">
              Attribute Table
            </div>
            <div className="text-[10px] text-[var(--gis-ink-muted)] truncate leading-tight">
              Explore feature details, properties, and stats
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
            title={isFilterOpen ? "Hide search filter" : "Show search filter"}
          >
            {isFilterOpen ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            className="gis-btn w-[22px] h-[22px] flex items-center justify-center"
            title="Collapse Attribute Table"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {isFilterOpen && (
        <div className="px-2 pb-2 shrink-0">
          <div className="relative flex items-center">
            <Search className="w-3 h-3 text-[var(--gis-ink-muted)] absolute left-2 pointer-events-none" />
            <input
              type="text"
              placeholder={currentLayer ? `Search in ${currentLayer.name}...` : "Filter towns..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full gis-sunken pl-6 pr-2 py-1 text-[11px] text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="gis-divider-h mx-1.5" />

      {/* Active Layers Switcher */}
      <div className="px-2.5 py-2 space-y-1.5 shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--gis-ink-muted)] tracking-wide">
          <Layers className="w-3 h-3" />
          <span>ACTIVE LAYERS ({currentLayer ? activeLayersWithData.length : 1})</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {currentLayer ? (
            activeLayersWithData.map((layer) => {
              const isSelected = currentLayer.id === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedLayerName(layer.name)}
                  className={`gis-btn px-2 py-[2px] text-[10px] flex items-center gap-1.5 ${
                    isSelected ? "gis-btn-active font-bold text-[var(--gis-ink)]" : ""
                  }`}
                >
                  <span className="truncate max-w-[140px]">{layer.name}</span>
                  <input
                    type="checkbox"
                    readOnly
                    checked={isSelected}
                    className="gis-checkbox pointer-events-none w-[11px] h-[11px]"
                  />
                </button>
              );
            })
          ) : (
            <div className="gis-raised px-2 py-[2px] text-[10px] font-semibold flex items-center gap-1.5 text-[var(--gis-ink)]">
              <span>District_Towns</span>
              <input
                type="checkbox"
                readOnly
                checked
                className="gis-checkbox pointer-events-none w-[11px] h-[11px]"
              />
            </div>
          )}
        </div>
      </div>

      {/* Totals Strip */}
      <div className="px-2.5 pb-1.5 flex items-center justify-between text-[10px] font-bold shrink-0">
        <span>
          Total: <span className="font-mono tabular-nums">{totalCount}</span>
        </span>
        <span>
          Filtered: <span className="font-mono tabular-nums">{filteredCount}</span>
        </span>
        <span>
          Selected: <span className="font-mono tabular-nums">{selectedCount}</span>
        </span>
      </div>

      {/* Full-Height Classic Spreadsheet Table */}
      <div className="flex-1 min-h-0 mx-1.5 mb-1.5 gis-sunken overflow-auto gis-scroll bg-[var(--gis-well)]">
        <table className="w-full text-left text-[11px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[var(--gis-chrome)] text-[var(--gis-ink)]">
              <th className="py-1.5 px-2 text-center border-r border-b border-[var(--gis-shadow)] font-bold w-8 text-[10px]">
                #
              </th>
              <th className="py-1.5 px-2 border-r border-b border-[var(--gis-shadow)] font-bold w-[68px] text-[10px]">
                LOCATE
              </th>
              {currentLayer ? (
                columnKeys.map((key) => (
                  <th
                    key={key}
                    className="py-1.5 px-2 border-r border-b border-[var(--gis-shadow)] font-bold uppercase whitespace-nowrap text-[10px]"
                  >
                    {key}
                  </th>
                ))
              ) : (
                <>
                  <th className="py-1.5 px-2 border-r border-b border-[var(--gis-shadow)] font-bold text-[10px]">
                    NAME
                  </th>
                  <th className="py-1.5 px-2 border-r border-b border-[var(--gis-shadow)] font-bold text-[10px]">
                    DISTRICT
                  </th>
                  <th className="py-1.5 px-2 border-r border-b border-[var(--gis-shadow)] font-bold text-[10px]">
                    STATE
                  </th>
                  <th className="py-1.5 px-2 border-b border-[var(--gis-shadow)] font-bold text-[10px] whitespace-nowrap">
                    DISTRICT_CODE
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
                      className={`h-[26px] cursor-pointer ${
                        isSelected
                          ? "bg-[var(--gis-accent-soft)] text-[var(--gis-ink)] font-semibold"
                          : "bg-[var(--gis-well)] text-[var(--gis-ink)] hover:bg-[var(--gis-row-hover)]"
                      }`}
                    >
                      <td className="px-2 text-center font-mono tabular-nums text-[10px] border-r border-b border-[var(--gis-grid)]">
                        {index + 1}
                      </td>
                      <td className="px-1.5 border-r border-b border-[var(--gis-grid)]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onFeatureSelect(feat);
                          }}
                          className="gis-btn px-1.5 py-[1px] text-[10px] font-bold flex items-center gap-1"
                        >
                          <Search className="w-2.5 h-2.5" />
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
                      className={`h-[26px] cursor-pointer ${
                        isSelected
                          ? "bg-[var(--gis-accent-soft)] text-[var(--gis-ink)] font-semibold"
                          : "bg-[var(--gis-well)] text-[var(--gis-ink)] hover:bg-[var(--gis-row-hover)]"
                      }`}
                    >
                      <td className="px-2 text-center font-mono tabular-nums text-[10px] border-r border-b border-[var(--gis-grid)]">
                        {place.rank}
                      </td>
                      <td className="px-1.5 border-r border-b border-[var(--gis-grid)]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectKeyPlace?.(place);
                          }}
                          className="gis-btn px-1.5 py-[1px] text-[10px] font-bold flex items-center gap-1"
                        >
                          <Search className="w-2.5 h-2.5" />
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

            {/* Classic desktop trailing blank spreadsheet grid rows */}
            {Array.from({ length: fillerCount }).map((_, idx) => (
              <tr key={`empty-${idx}`} className="h-[26px] bg-[var(--gis-well)]">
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
        <div className="px-2 pb-1.5 flex items-center justify-between text-[10px] shrink-0">
          <span className="font-mono tabular-nums text-[var(--gis-ink-muted)]">
            {(currentPage - 1) * 50 + 1}–{Math.min(currentPage * 50, filteredFeatures.length)} of{" "}
            {filteredFeatures.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="gis-btn px-2 py-[1px] text-[9px] font-bold"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={currentPage >= Math.ceil(filteredFeatures.length / 50)}
              onClick={() =>
                setCurrentPage((p) => Math.min(Math.ceil(filteredFeatures.length / 50), p + 1))
              }
              className="gis-btn px-2 py-[1px] text-[9px] font-bold"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Pinned Bottom Server Status Bar */}
      <div className="gis-divider-h mx-1.5" />
      <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-1.5 text-[var(--gis-ink)] font-semibold min-w-0">
          <Globe className="w-3.5 h-3.5 text-[#1e6a6a] dark:text-teal-400 shrink-0" />
          <span className="truncate">Geo Spatial Server</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 font-bold text-[10px]">
          <span
            className="w-2.5 h-2.5 inline-block shrink-0"
            style={{
              backgroundColor: isOffline ? "var(--gis-status-warn)" : "var(--gis-status-ok)",
            }}
          />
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
