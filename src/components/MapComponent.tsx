import React, { useEffect, useRef, useState, useMemo, useCallback } from "react";
import L from "leaflet";
import { GisFeature, LayerConfig, BaseMap } from "../types";
import { KEY_PLACES, KeyPlace } from "../constants/keyPlaces";
import { Maximize2, Search, X, MapPin, Plus, Minus, Move, LocateFixed } from "lucide-react";

interface MapComponentProps {
  features: GisFeature[];
  layers: LayerConfig[];
  activeBaseMap: string;
  baseMaps: BaseMap[];
  selectedFeature: GisFeature | null;
  onFeatureSelect: (feature: GisFeature | null) => void;
  hoveredFeature: GisFeature | null;
  setHoveredFeature: (feature: GisFeature | null) => void;
  isTableCollapsed: boolean;
  setIsTableCollapsed: (collapsed: boolean) => void;
  isSidebarCollapsed: boolean;
  measureMode: "none" | "distance" | "area";
  measurePoints: { lat: number; lng: number }[];
  setMeasurePoints: React.Dispatch<React.SetStateAction<{ lat: number; lng: number }[]>>;
  zoomToLayerName: string | null;
  clearZoomToLayer: () => void;
  toggleLayer: (id: string) => void;
  theme?: "light" | "dark";
  onToggleTheme?: () => void;
  selectedKeyPlaceId?: string | null;
  onSelectKeyPlace?: (place: KeyPlace) => void;
  fitExtentTrigger?: number;
}

const isLatLngValid = (latlng: any): boolean => {
  if (!latlng) return false;
  const lat = latlng.lat !== undefined ? latlng.lat : Array.isArray(latlng) ? latlng[0] : null;
  const lng = latlng.lng !== undefined ? latlng.lng : Array.isArray(latlng) ? latlng[1] : null;
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    !isNaN(lat) &&
    !isNaN(lng) &&
    isFinite(lat) &&
    isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};

const isBoundsValid = (bounds: L.LatLngBounds | null | undefined): boolean => {
  if (!bounds || typeof bounds.isValid !== "function" || !bounds.isValid()) return false;
  try {
    return isLatLngValid(bounds.getSouthWest()) && isLatLngValid(bounds.getNorthEast());
  } catch {
    return false;
  }
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getFeatureLabel = (props: Record<string, any> | undefined): string => {
  if (!props) return "Selected Feature";
  const candidates = [
    props.village_name,
    props.Village_Name,
    props.VILLAGE_NAME,
    props.vill_name,
    props.VILL_NAME,
    props.vil_name,
    props.VIL_NAME,
    props.village,
    props.Village,
    props.VILLAGE,
    props.name,
    props.Name,
    props.NAME,
    props.place_name,
    props.Place_Name,
    props.town_name,
    props.block_name,
    props.Block_Name,
    props.tehsil_name,
    props.Tehsil_Name,
    props.label,
    props.Label,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && String(c).trim() !== "") {
      return String(c).trim();
    }
  }
  return String(props.layer || props.Layer || props.LAYER || "Selected Feature");
};

// Safe geometry helper guards are applied inline on map/layer operations

export default function MapComponent({
  features,
  layers,
  activeBaseMap,
  baseMaps,
  selectedFeature,
  onFeatureSelect,
  setHoveredFeature,
  isTableCollapsed,
  setIsTableCollapsed,
  isSidebarCollapsed,
  measureMode,
  measurePoints,
  setMeasurePoints,
  zoomToLayerName,
  clearZoomToLayer,
  toggleLayer,
  selectedKeyPlaceId,
  onSelectKeyPlace,
  fitExtentTrigger = 0,
}: MapComponentProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const geojsonLayersRef = useRef<Record<string, L.GeoJSON>>({});
  const keyPlacesGroupRef = useRef<L.FeatureGroup | null>(null);
  const selectionHighlightRef = useRef<L.Layer | null>(null);
  const measureGroupRef = useRef<L.FeatureGroup | null>(null);
  const measureRendererRef = useRef<L.SVG | null>(null);
  const previewLineRef = useRef<L.Polyline | null>(null);
  const previewPolyRef = useRef<L.Polygon | null>(null);
  const measurePointsRef = useRef<{ lat: number; lng: number }[]>(measurePoints);
  const latRef = useRef<HTMLSpanElement>(null);
  const lngRef = useRef<HTMLSpanElement>(null);
  const measureModeRef = useRef(measureMode);
  const layersRef = useRef<LayerConfig[]>(layers);
  layersRef.current = layers;

  useEffect(() => {
    measureModeRef.current = measureMode;
  }, [measureMode]);

  useEffect(() => {
    measurePointsRef.current = measurePoints;
  }, [measurePoints]);

  const [zoomLevel, setZoomLevel] = useState<number>(9);
  const [mapSearchQuery, setMapSearchQuery] = useState<string>("");
  const [showMapSuggestions, setShowMapSuggestions] = useState<boolean>(false);

  const searchSuggestions = useMemo(() => {
    const q = mapSearchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: Array<
      | { kind: "place"; place: KeyPlace; label: string; tag: string }
      | { kind: "feature"; feature: GisFeature; label: string; tag: string }
    > = [];

    KEY_PLACES.forEach((place) => {
      if (place.name.toLowerCase().includes(q) || place.tehsil.toLowerCase().includes(q)) {
        results.push({ kind: "place", place, label: place.name, tag: "Town" });
      }
    });

    const seenNames = new Set<string>();
    for (const feat of features) {
      const name =
        feat.properties.name ||
        feat.properties.Name ||
        feat.properties.village_name ||
        feat.properties.Village_Name ||
        "";
      if (name && typeof name === "string") {
        const lower = name.toLowerCase();
        if (lower.includes(q) && !seenNames.has(lower)) {
          seenNames.add(lower);
          const layerName =
            feat.properties.layer || feat.properties.Layer || feat.properties.LAYER || "GIS";
          results.push({
            kind: "feature",
            feature: feat,
            label: name,
            tag: layerName.replace("USN-", "").replace("Pithoragarh-", "").replace("-Boundary", ""),
          });
          if (results.length >= 10) break;
        }
      }
    }

    return results.slice(0, 8);
  }, [features, mapSearchQuery]);

  const featuresByLayer = useMemo(() => {
    const grouped: Record<string, GisFeature[]> = {};
    features.forEach((feat) => {
      const layerName =
        feat.properties.layer ||
        feat.properties.Layer ||
        feat.properties.LAYER ||
        "General Feature";
      const key = layerName.toLowerCase();
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(feat);
    });
    return grouped;
  }, [features]);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [30.08, 80.32],
      zoom: 9,
      zoomControl: false,
      preferCanvas: false,
      fadeAnimation: false,
    });

    // Dedicated top SVG pane for sharp, non-blocking measurement lines & polygons
    const tilePane = map.getPane("tilePane");
    if (tilePane) {
      tilePane.style.zIndex = "200";
      tilePane.style.opacity = "1";
      tilePane.style.visibility = "visible";
    }
    const measurePane = map.createPane("measurePane");
    measurePane.style.zIndex = "650";
    measurePane.style.pointerEvents = "none";
    measurePane.style.background = "transparent";
    measureRendererRef.current = L.svg({ pane: "measurePane" });
    measureGroupRef.current = L.featureGroup().addTo(map);

    L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);

    mapInstanceRef.current = map;
    setZoomLevel(map.getZoom());

    const updateMeasurePreview = (cursorLatLng: L.LatLng | null) => {
      const mode = measureModeRef.current;
      const pts = measurePointsRef.current;
      if (mode === "none" || pts.length === 0) return;

      const committed = pts.map((p) => L.latLng(p.lat, p.lng));
      const previewPts = cursorLatLng ? [...committed, cursorLatLng] : committed;

      if (mode === "distance") {
        if (previewLineRef.current) {
          previewLineRef.current.setLatLngs(previewPts.length >= 2 ? previewPts : []);
        }
      } else if (mode === "area") {
        if (previewPts.length >= 3) {
          previewPolyRef.current?.setLatLngs(previewPts);
          previewLineRef.current?.setLatLngs([]);
        } else if (previewPts.length === 2) {
          previewLineRef.current?.setLatLngs(previewPts);
          previewPolyRef.current?.setLatLngs([]);
        } else {
          previewLineRef.current?.setLatLngs([]);
          previewPolyRef.current?.setLatLngs([]);
        }
      }
    };

    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      const latVal = Number(e.latlng.lat.toFixed(4));
      const lngVal = Number(e.latlng.lng.toFixed(4));
      if (latRef.current) latRef.current.textContent = latVal.toFixed(4);
      if (lngRef.current) lngRef.current.textContent = lngVal.toFixed(4);
      if (measureModeRef.current !== "none" && measurePointsRef.current.length > 0) {
        updateMeasurePreview(e.latlng);
      }
    });

    map.on("mouseout", () => {
      if (measureModeRef.current !== "none" && measurePointsRef.current.length > 0) {
        updateMeasurePreview(null);
      }
    });

    map.on("zoomend", () => {
      setZoomLevel(map.getZoom());
    });

    const resizeObserver = new ResizeObserver(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize({ animate: false });
      }
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      tileLayerRef.current = null;
      geojsonLayersRef.current = {};
      keyPlacesGroupRef.current = null;
      selectionHighlightRef.current = null;
      measureGroupRef.current = null;
      measureRendererRef.current = null;
      previewLineRef.current = null;
      previewPolyRef.current = null;
    };
  }, []);

  // 2. Basemap Tile Layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const currentBase = baseMaps.find((b) => b.id === activeBaseMap) || baseMaps[0];
    if (currentBase) {
      const tile = L.tileLayer(currentBase.url, {
        pane: "tilePane",
        zIndex: 1,
        attribution: currentBase.attribution,
        maxZoom: 19,
        keepBuffer: 4,
        updateWhenIdle: false,
      });

      // Fallback individual failed tiles to Esri World Topo (or CartoDB Light) and ensure visibility
      tile.on("tileerror", (ev: L.TileErrorEvent) => {
        const img = ev.tile as HTMLImageElement | undefined;
        const coords = ev.coords;
        if (!img || !coords || img.dataset.fallbackApplied === "true") return;
        img.dataset.fallbackApplied = "true";
        img.addEventListener(
          "load",
          () => {
            img.classList.add("leaflet-tile-loaded");
            img.style.visibility = "visible";
            img.style.opacity = "1";
          },
          { once: true }
        );
        const fallbackUrl =
          currentBase.id === "light" || currentBase.id === "osm"
            ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${coords.z}/${coords.y}/${coords.x}`
            : `https://a.basemaps.cartocdn.com/light_all/${coords.z}/${coords.x}/${coords.y}.png`;
        img.src = fallbackUrl;
      });

      tile.addTo(map);
      tile.bringToBack();
      tileLayerRef.current = tile;
    }
  }, [activeBaseMap, baseMaps]);

  // 2.5 Subtle clickable markers for district towns when no DB features loaded (or selected)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!keyPlacesGroupRef.current) {
      keyPlacesGroupRef.current = L.featureGroup().addTo(map);
    } else {
      keyPlacesGroupRef.current.clearLayers();
    }

    if (features.length > 0 && !selectedKeyPlaceId) return;

    KEY_PLACES.forEach((place) => {
      const isSelected = selectedKeyPlaceId === place.id;
      if (features.length > 0 && !isSelected) return;
      const marker = L.circleMarker([place.lat, place.lng], {
        radius: isSelected ? 6.5 : 4.5,
        color: "#000000",
        fillColor: isSelected ? "#1d4ed8" : "#475569",
        weight: isSelected ? 2 : 1.2,
        opacity: 1,
        fillOpacity: 0.9,
      });
      marker.bindTooltip(
        `<div style="font-size:10px;"><strong>${escapeHtml(place.name)}</strong><div style="color:#555;">Elev. ${escapeHtml(place.elevation)}</div></div>`,
        { direction: "top", offset: [0, -8], permanent: isSelected }
      );
      marker.on("click", (e: L.LeafletMouseEvent) => {
        if (measureModeRef.current !== "none") {
          setMeasurePoints((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
          L.DomEvent.stopPropagation(e);
          return;
        }
        onSelectKeyPlace?.(place);
      });
      marker.addTo(keyPlacesGroupRef.current!);
    });
  }, [features.length, selectedKeyPlaceId, onSelectKeyPlace]);

  // Pan to selected Key Place
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedKeyPlaceId) return;
    const place = KEY_PLACES.find((p) => p.id === selectedKeyPlaceId);
    if (place) {
      map.setView([place.lat, place.lng], Math.max(map.getZoom(), 11), { animate: true });
    }
  }, [selectedKeyPlaceId]);

  // 3. Render GIS vector layers
  const isInitialLoadRef = useRef<boolean>(true);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const visibleLayerIds = new Set(layers.filter((l) => l.visible).map((l) => l.id));

    Object.keys(geojsonLayersRef.current).forEach((layerId) => {
      if (!visibleLayerIds.has(layerId)) {
        map.removeLayer(geojsonLayersRef.current[layerId]);
        delete geojsonLayersRef.current[layerId];
      }
    });

    const applyLayerStyleRecursive = (subLayer: L.Layer, conf: LayerConfig) => {
      if (subLayer instanceof L.CircleMarker) {
        const pointRadius =
          conf.radius ?? (conf.name.toLowerCase().includes("village") ? 4.5 : 6);
        subLayer.setRadius(pointRadius);
        subLayer.setStyle({
          color: conf.strokeColor || "#ffffff",
          fill: true,
          fillColor: conf.color,
          weight: conf.weight,
          opacity: conf.opacity,
          fillOpacity: conf.opacity,
          stroke: conf.weight > 0,
        });
        subLayer.redraw();
        return;
      }

      if (subLayer instanceof L.Polygon) {
        const hasFill = conf.fillOpacity > 0 && conf.fillColor !== "transparent";
        subLayer.setStyle({
          color: conf.color,
          fill: hasFill,
          fillColor: hasFill ? conf.fillColor : "transparent",
          weight: conf.weight,
          opacity: conf.opacity,
          fillOpacity: hasFill ? conf.fillOpacity : 0,
          dashArray: conf.dashArray || "",
          stroke: conf.weight > 0,
        });
        subLayer.redraw();
        const el = (subLayer as any)._path as SVGElement | undefined;
        if (el) {
          if (conf.dashArray) el.setAttribute("stroke-dasharray", conf.dashArray);
          else el.removeAttribute("stroke-dasharray");
        }
        return;
      }

      if (subLayer instanceof L.Path) {
        subLayer.setStyle({
          color: conf.color,
          fill: false,
          weight: conf.weight,
          opacity: conf.opacity,
          dashArray: conf.dashArray || "",
          stroke: conf.weight > 0,
        });
        subLayer.redraw();
        const el = (subLayer as any)._path as SVGElement | undefined;
        if (el) {
          if (conf.dashArray) el.setAttribute("stroke-dasharray", conf.dashArray);
          else el.removeAttribute("stroke-dasharray");
        }
        return;
      }

      if (subLayer instanceof L.LayerGroup) {
        subLayer.eachLayer((child) => applyLayerStyleRecursive(child, conf));
      }
    };

    layers.forEach((layerConf) => {
      if (!layerConf.visible) return;
      const existingLayer = geojsonLayersRef.current[layerConf.id];

      if (existingLayer) {
        try {
          applyLayerStyleRecursive(existingLayer, layerConf);
        } catch {}
        return;
      }

      const rawLayerFeatures = featuresByLayer[layerConf.name.toLowerCase()] || [];
      const layerFeatures = rawLayerFeatures.filter(
        (feat) =>
          feat?.geometry?.type &&
          Array.isArray(feat.geometry.coordinates) &&
          feat.geometry.coordinates.length > 0
      );
      if (layerFeatures.length === 0) return;

      try {
        const geoJsonLayer = L.geoJSON(
          { type: "FeatureCollection", features: layerFeatures } as any,
          {
            interactive: true,
            style: () => {
              const live = layersRef.current.find((l) => l.id === layerConf.id) || layerConf;
              const isPolygon = live.type === "polygon";
              const hasFill = isPolygon && live.fillOpacity > 0 && live.fillColor !== "transparent";
              return {
                color: live.color,
                fill: hasFill,
                fillColor: hasFill ? live.fillColor : "transparent",
                weight: live.weight,
                opacity: live.opacity,
                fillOpacity: hasFill ? live.fillOpacity : 0,
                dashArray: live.dashArray || undefined,
              };
            },
            pointToLayer: (_f: any, latlng: L.LatLng) => {
              const live = layersRef.current.find((l) => l.id === layerConf.id) || layerConf;
              const pointRadius =
                live.radius ?? (live.name.toLowerCase().includes("village") ? 4.5 : 6);
              return L.circleMarker(latlng, {
                radius: pointRadius,
                color: live.strokeColor || "#ffffff",
                fillColor: live.color,
                weight: live.weight,
                opacity: live.opacity,
                fillOpacity: live.opacity,
              });
            },
            onEachFeature: (feature: any, layer: L.Layer) => {
              const props = feature.properties || {};
              const name =
                props.name ||
                props.Name ||
                props.village_name ||
                props.Village_Name ||
                "Unlabeled Feature";

              layer.bindTooltip(
                `<div style="font-size:10px;"><strong>${name}</strong><div style="color:#555;font-family:monospace;">${layerConf.name}</div></div>`,
                { sticky: true, opacity: 0.95 }
              );

              layer.on({
                mouseover: () => {
                  if (measureModeRef.current !== "none") return;
                  const live = layersRef.current.find((l) => l.id === layerConf.id) || layerConf;
                  setHoveredFeature(feature);
                  if (layer instanceof L.Path) {
                    try {
                      layer.setStyle({ weight: live.weight + 1.5, color: "#1c4e8a" });
                    } catch {}
                  }
                },
                mouseout: () => {
                  if (measureModeRef.current !== "none") return;
                  const live = layersRef.current.find((l) => l.id === layerConf.id) || layerConf;
                  setHoveredFeature(null);
                  try {
                    applyLayerStyleRecursive(layer, live);
                  } catch {}
                },
                click: (e: L.LeafletMouseEvent) => {
                  if (measureModeRef.current !== "none") {
                    setMeasurePoints((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
                    L.DomEvent.stopPropagation(e);
                    return;
                  }
                  onFeatureSelect(feature);
                  setIsTableCollapsed(false);
                  L.DomEvent.stopPropagation(e);
                },
              });
            },
          }
        );

        geoJsonLayer.addTo(map);
        geojsonLayersRef.current[layerConf.id] = geoJsonLayer;
      } catch (err) {
        console.error(`Error adding layer ${layerConf.name}:`, err);
      }
    });

    // Enforce consistent draw/click order regardless of toggle sequence:
    // District boundary deepest -> other polygons -> linestrings -> points on top
    const orderedActive = [...layers].filter((l) => l.visible && geojsonLayersRef.current[l.id]);
    const polygonLayers = orderedActive.filter((l) => l.type === "polygon");
    const lineLayers = orderedActive.filter((l) => l.type === "linestring");
    const pointLayers = orderedActive.filter((l) => l.type === "point");

    polygonLayers.forEach((l) => {
      try {
        geojsonLayersRef.current[l.id].bringToBack();
      } catch {}
    });
    const districtLayer = polygonLayers.find((l) => {
      const lower = l.name.toLowerCase();
      return lower === "district-boundary" || lower === "district_boundary";
    });
    if (districtLayer) {
      try {
        geojsonLayersRef.current[districtLayer.id].bringToBack();
      } catch {}
    }
    lineLayers.forEach((l) => {
      try {
        geojsonLayersRef.current[l.id].bringToFront();
      } catch {}
    });
    pointLayers.forEach((l) => {
      try {
        geojsonLayersRef.current[l.id].bringToFront();
      } catch {}
    });

    if (features.length > 0 && isInitialLoadRef.current) {
      try {
        const activeGeoJsons = Object.values(geojsonLayersRef.current);
        if (activeGeoJsons.length > 0) {
          const bounds = new L.FeatureGroup(activeGeoJsons as L.Layer[]).getBounds();
          if (isBoundsValid(bounds) && map.getSize().x > 0) {
            map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
            isInitialLoadRef.current = false;
          }
        }
      } catch {}
    }
  }, [features, layers, featuresByLayer, onFeatureSelect, setHoveredFeature, setIsTableCollapsed]);

  // 3.5 Zoom to layer
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !zoomToLayerName) return;

    try {
      const matched = layers.find((l) => l.name === zoomToLayerName);
      if (matched && !matched.visible) toggleLayer(matched.id);
      const layerFeatures = featuresByLayer[zoomToLayerName.toLowerCase()] || [];
      if (layerFeatures.length > 0) {
        const bounds = L.geoJSON({ type: "FeatureCollection", features: layerFeatures } as any).getBounds();
        if (isBoundsValid(bounds) && map.getSize().x > 0) {
          map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14, animate: true });
        }
      }
    } finally {
      clearZoomToLayer();
    }
  }, [zoomToLayerName, layers, featuresByLayer, clearZoomToLayer, toggleLayer]);

  // 4. Highlight selected feature
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (selectionHighlightRef.current) {
      map.removeLayer(selectionHighlightRef.current);
      selectionHighlightRef.current = null;
    }

    if (!selectedFeature) return;
    const props = selectedFeature.properties || {};
    const label = getFeatureLabel(props);
    const layerName = String(props.layer || props.Layer || props.LAYER || "");
    if (label) setMapSearchQuery(label);

    try {
      const geomType = (selectedFeature.geometry?.type || "").toLowerCase();
      const isPolygonSelection = geomType.includes("polygon");
      const isPointSelection = geomType.includes("point");

      const highlightGroup = L.featureGroup();
      const highlightLayer = L.geoJSON(selectedFeature as any, {
        interactive: false,
        style: {
          color: "#b91c1c",
          fill: !isPolygonSelection,
          fillColor: isPolygonSelection ? "transparent" : "#fecaca",
          weight: 4,
          opacity: 1,
          fillOpacity: isPolygonSelection ? 0 : 0.35,
          interactive: false,
        },
        pointToLayer: (_f: any, latlng: L.LatLng) =>
          L.circleMarker(latlng, {
            radius: 9,
            color: "#b91c1c",
            fillColor: "#ef4444",
            weight: 3,
            opacity: 1,
            fillOpacity: 0.45,
            interactive: false,
          }),
      });
      highlightLayer.addTo(highlightGroup);

      const bounds = highlightLayer.getBounds();
      if (isBoundsValid(bounds)) {
        const center = bounds.getCenter();
        const safeLabel = escapeHtml(label);
        const safeLayer = escapeHtml(layerName);
        const tooltipHtml = safeLayer && safeLayer !== safeLabel
          ? `<div style="font-size:11px;line-height:1.25;white-space:nowrap;"><strong>${safeLabel}</strong><div style="font-size:9px;color:#4b4b4b;font-family:monospace;">${safeLayer}</div></div>`
          : `<div style="font-size:11px;line-height:1.25;white-space:nowrap;"><strong>${safeLabel}</strong></div>`;

        L.tooltip({
          permanent: true,
          direction: "top",
          offset: [0, isPointSelection ? -12 : -6],
          interactive: false,
        })
          .setLatLng(center)
          .setContent(tooltipHtml)
          .addTo(highlightGroup);
      }

      highlightGroup.addTo(map);
      if (isPolygonSelection) {
        highlightLayer.bringToBack();
      }
      selectionHighlightRef.current = highlightGroup;

      if (isBoundsValid(bounds) && map.getSize().x > 0) {
        if (isPointSelection) {
          map.setView(bounds.getCenter(), Math.max(map.getZoom(), 14), { animate: true });
        } else {
          map.fitBounds(bounds, { padding: [100, 100], maxZoom: 13, animate: true });
        }
      }
    } catch {}
  }, [selectedFeature]);

  // 4.1 Measurement graphics (rendered on dedicated SVG measurePane above all layers)
  // Live rubber-band preview updates via refs on mousemove to prevent tearing down layers or stalling tiles
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!measureGroupRef.current) {
      measureGroupRef.current = L.featureGroup().addTo(map);
    } else {
      measureGroupRef.current.clearLayers();
    }
    previewLineRef.current = null;
    previewPolyRef.current = null;

    if (!measureRendererRef.current) {
      const pane = map.getPane("measurePane") || map.createPane("measurePane");
      pane.style.zIndex = "650";
      pane.style.pointerEvents = "none";
      pane.style.background = "transparent";
      measureRendererRef.current = L.svg({ pane: "measurePane" });
    }

    const group = measureGroupRef.current;
    const renderer = measureRendererRef.current;
    if (measureMode === "none") return;

    const latlngs = measurePoints.map((p) => L.latLng(p.lat, p.lng));
    if (latlngs.length === 0) return;

    if (measureMode === "distance") {
      previewLineRef.current = L.polyline(latlngs.length >= 2 ? latlngs : [], {
        renderer,
        pane: "measurePane",
        color: "#dc2626",
        dashArray: "8, 6",
        weight: 3,
        opacity: 0.95,
        interactive: false,
      }).addTo(group);
    } else if (measureMode === "area") {
      previewLineRef.current = L.polyline(latlngs.length === 2 ? latlngs : [], {
        renderer,
        pane: "measurePane",
        color: "#15803d",
        dashArray: "8, 6",
        weight: 3,
        opacity: 0.95,
        interactive: false,
      }).addTo(group);

      previewPolyRef.current = L.polygon(latlngs.length >= 3 ? latlngs : [], {
        renderer,
        pane: "measurePane",
        color: "#15803d",
        fill: true,
        fillColor: "#16a34a",
        fillOpacity: 0.25,
        dashArray: "8, 6",
        weight: 3,
        opacity: 0.95,
        interactive: false,
      }).addTo(group);
    }

    latlngs.forEach((latlng, idx) => {
      const marker = L.circleMarker(latlng, {
        renderer,
        pane: "measurePane",
        radius: 6,
        color: "#000000",
        fillColor: measureMode === "distance" ? "#dc2626" : "#15803d",
        weight: 1.5,
        opacity: 1,
        fillOpacity: 1,
        interactive: false,
      }).addTo(group);

      let label = `Vertex ${idx + 1}`;
      if (measureMode === "distance") {
        if (idx === 0) label = "Start";
        else {
          let sub = 0;
          for (let i = 0; i < idx; i++) sub += latlngs[i].distanceTo(latlngs[i + 1]);
          label = `Pt ${idx + 1}: ${sub < 1000 ? `${sub.toFixed(0)} m` : `${(sub / 1000).toFixed(2)} km`}`;
        }
      }
      marker.bindTooltip(`<strong>${label}</strong>`, {
        permanent: true,
        direction: "top",
        offset: [0, -6],
      });
    });

    if (measureMode === "area" && latlngs.length >= 3) {
      const avgLat = latlngs.reduce((s, ll) => s + ll.lat, 0) / latlngs.length;
      const avgLng = latlngs.reduce((s, ll) => s + ll.lng, 0) / latlngs.length;
      const refLat = (avgLat * Math.PI) / 180;
      const R = 6371000;
      const projected = latlngs.map((ll) => ({
        x: ((ll.lng * Math.PI) / 180) * R * Math.cos(refLat),
        y: ((ll.lat * Math.PI) / 180) * R,
      }));
      let area = 0;
      for (let i = 0; i < projected.length; i++) {
        const j = (i + 1) % projected.length;
        area += projected[i].x * projected[j].y - projected[j].x * projected[i].y;
      }
      const sqM = Math.abs(area) / 2;
      const displayArea = sqM < 100000 ? `${sqM.toFixed(1)} m²` : `${(sqM / 1000000).toFixed(2)} km²`;
      L.marker([avgLat, avgLng], {
        pane: "measurePane",
        interactive: false,
        icon: L.divIcon({
          className: "bg-transparent border-0 pointer-events-none",
          html: `<div style="background:#1c4e8a;color:#ffffff;border:1px solid #ffffff;box-shadow:1px 1px 2px #000;padding:2px 6px;font-size:10px;font-weight:700;white-space:nowrap;font-family:'Courier New',monospace;">Area: ${displayArea}</div>`,
          iconSize: [120, 22],
          iconAnchor: [60, 11],
        }),
      }).addTo(group);
    }
  }, [measurePoints, measureMode]);

  // 4.2 Map click for measurement
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (measureMode === "none") return;
      setMeasurePoints((prev) => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
    };
    map.on("click", handleMapClick);
    return () => {
      map.off("click", handleMapClick);
    };
  }, [measureMode, setMeasurePoints]);

  // 5. Invalidate map size when panes toggle
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.invalidateSize();
    const timer = setTimeout(() => map.invalidateSize(), 180);
    return () => clearTimeout(timer);
  }, [isTableCollapsed, isSidebarCollapsed]);

  const handleZoomToDistrict = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    try {
      const activeGeoJsons = Object.values(geojsonLayersRef.current);
      if (activeGeoJsons.length > 0) {
        const bounds = new L.FeatureGroup(activeGeoJsons as L.Layer[]).getBounds();
        if (isBoundsValid(bounds) && map.getSize().x > 0) {
          map.fitBounds(bounds, { padding: [40, 40], animate: true });
          return;
        }
      }
    } catch {}
    map.setView([30.08, 80.32], 9, { animate: true });
  }, []);

  useEffect(() => {
    if (fitExtentTrigger > 0) handleZoomToDistrict();
  }, [fitExtentTrigger, handleZoomToDistrict]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchSuggestions.length === 0) return;
    const first = searchSuggestions[0];
    setMapSearchQuery(first.label);
    setShowMapSuggestions(false);
    if (first.kind === "place") {
      onSelectKeyPlace?.(first.place);
      setIsTableCollapsed(false);
    } else {
      onFeatureSelect(first.feature);
      setIsTableCollapsed(false);
    }
  };

  return (
    <div className="relative flex-1 flex flex-col min-w-0 min-h-0 gis-sunken p-0 overflow-hidden">
      <div
        id="gis-map"
        ref={mapContainerRef}
        className={`flex-1 w-full h-full z-0 ${measureMode !== "none" ? "cursor-crosshair" : ""}`}
      />

      {/* Top-Left Floating Win2000 Address/Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="absolute top-2 left-2 z-[1001] w-[min(300px,calc(100%-175px))]"
      >
        <div className="gis-panel p-[3px] flex items-center gap-1">
          <div className="relative flex-1 flex items-center gis-sunken bg-[var(--gis-well)]">
            <Search className="w-3.5 h-3.5 text-[var(--gis-ink-muted)] absolute left-1.5 pointer-events-none" />
            <input
              type="text"
              className="w-full text-[11px] pl-6 pr-5 py-[3px] bg-transparent text-[var(--gis-ink)] placeholder:text-[var(--gis-ink-muted)] focus:outline-none"
              placeholder="Search villages/boundaries..."
              value={mapSearchQuery}
              onChange={(e) => {
                setMapSearchQuery(e.target.value);
                setShowMapSuggestions(e.target.value.trim().length > 0);
              }}
              onFocus={() => {
                if (mapSearchQuery.trim().length > 0) setShowMapSuggestions(true);
              }}
            />
            {mapSearchQuery && (
              <button
                type="button"
                onClick={() => {
                  setMapSearchQuery("");
                  setShowMapSuggestions(false);
                }}
                className="absolute right-1 p-0.5 text-[var(--gis-ink-muted)] hover:text-[var(--gis-ink)] cursor-pointer"
                title="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="gis-btn h-[22px] px-2 text-[11px] flex items-center gap-1 shrink-0"
            title="Locate match"
          >
            <LocateFixed className="w-3 h-3 text-[#006e1a]" />
            <span>Go</span>
          </button>
        </div>

        {showMapSuggestions && searchSuggestions.length > 0 && (
          <div className="gis-panel mt-[2px] max-h-56 overflow-y-auto gis-scroll bg-[var(--gis-well)]">
            {searchSuggestions.map((item) => {
              const key = item.kind === "place" ? item.place.id : item.feature.id;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setMapSearchQuery(item.label);
                    setShowMapSuggestions(false);
                    if (item.kind === "place") onSelectKeyPlace?.(item.place);
                    else onFeatureSelect(item.feature);
                    setIsTableCollapsed(false);
                  }}
                  className="w-full text-left px-2 py-1 text-[11px] text-[var(--gis-ink)] hover:bg-[var(--gis-selection-bg)] hover:text-[var(--gis-selection-ink)] flex items-center justify-between gap-2 border-b border-[var(--gis-grid)] last:border-b-0 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate font-bold">{item.label}</span>
                  </span>
                  <span className="text-[9px] font-mono uppercase opacity-75 shrink-0">
                    {item.tag}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </form>

      {/* Top-Right Fit District Extent + Classic Win2000 Zoom Stack */}
      <div className="absolute top-2 right-2 z-[1001] flex items-start gap-1">
        <button
          type="button"
          onClick={handleZoomToDistrict}
          title="Zoom to Full District Extent"
          className="gis-btn h-[26px] px-2.5 text-[11px] flex items-center gap-1.5 whitespace-nowrap"
        >
          <Maximize2 className="w-3 h-3 text-[#0a246a]" />
          <span className="hidden sm:inline">Fit Extent</span>
        </button>

        <div className="flex flex-col gis-panel p-[1px]">
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            className="gis-btn w-[24px] h-[22px] flex items-center justify-center"
            title="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            className="gis-btn w-[24px] h-[22px] flex items-center justify-center"
            title="Zoom out"
          >
            <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {/* Bottom-Left Coordinate Tooltip Bar */}
      <div className="absolute bottom-7 left-2 z-[1000] win2k-tooltip px-2 py-[2px] flex items-center gap-2 text-[10px] font-mono tabular-nums">
        <Move className="w-3 h-3 shrink-0" />
        <span>
          X: <strong ref={lngRef}>80.3200</strong>
        </span>
        <span className="opacity-50">|</span>
        <span>
          Y: <strong ref={latRef}>30.0800</strong>
        </span>
        <span className="opacity-50">|</span>
        <span>
          Z: <strong>{zoomLevel}</strong>
        </span>
      </div>
    </div>
  );
}
