import express from "express";
import path from "path";
import { MongoClient } from "mongodb";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import proj4 from "proj4";
import zlib from "zlib";

dotenv.config();

const UTM_44N = "+proj=utm +zone=44 +ellps=WGS84 +datum=WGS84 +units=m +no_defs";
const WGS_84 = "+proj=longlat +datum=WGS84 +no_defs";

// Pre-compile the coordinate converter to avoid parsing projection strings for every coordinate conversion
const coordinateConverter = proj4(UTM_44N, WGS_84);

// Helper to recursively project coordinates from UTM Zone 44N to WGS84 (lat/lng)
function projectCoordinates(coordinates: any): any {
  if (!Array.isArray(coordinates)) {
    return coordinates;
  }
  
  if ((coordinates.length === 2 || coordinates.length === 3) && typeof coordinates[0] === "number" && typeof coordinates[1] === "number") {
    const x = coordinates[0];
    const y = coordinates[1];
    // Check if coordinates are in UTM range (e.g. > 1000)
    if (Math.abs(x) > 1000 || Math.abs(y) > 1000) {
      try {
        const [lng, lat] = coordinateConverter.forward([x, y]);
        if (isFinite(lng) && isFinite(lat)) {
          return coordinates.length === 3 ? [lng, lat, coordinates[2]] : [lng, lat];
        }
      } catch (e) {
        console.error("Proj4 conversion error for coordinates:", [x, y], e);
      }
    }
    return coordinates;
  }
  
  return coordinates.map(projectCoordinates);
}

const app = express();
const PORT = 3000;

const sanitizeEnv = (value?: string) =>
  (value ?? "").trim().replace(/^["']|["']$/g, "").trim();

const MONGODB_URI = sanitizeEnv(process.env.MONGODB_URI);
const MONGODB_DB = sanitizeEnv(process.env.MONGODB_DB);
const MONGODB_COLLECTION = sanitizeEnv(process.env.MONGODB_COLLECTION);

const hasValidMongoScheme = /^mongodb(\+srv)?:\/\/.+/i.test(MONGODB_URI);
const isMongoConfigured = Boolean(hasValidMongoScheme && MONGODB_DB && MONGODB_COLLECTION);

let mongoClient: MongoClient | null = null;
let mongoOfflineWarningLogged = false;

async function getMongoClient() {
  if (!isMongoConfigured) {
    if (!mongoOfflineWarningLogged) {
      if (MONGODB_URI && !hasValidMongoScheme) {
        console.warn("[AI Studio] MONGODB_URI is missing a valid mongodb:// or mongodb+srv:// scheme — running in offline mode with empty dataset.");
      } else {
        console.warn("[AI Studio] MongoDB env vars not configured — running in offline mode with empty dataset.");
      }
      mongoOfflineWarningLogged = true;
    }
    throw new Error("MongoDB is not configured");
  }
  if (!mongoClient) {
    try {
      const client = new MongoClient(MONGODB_URI, {
        serverSelectionTimeoutMS: 3000,
        connectTimeoutMS: 3000,
      });
      await client.connect();
      mongoClient = client;
      console.log("Connected to MongoDB Atlas successfully.");
    } catch (error) {
      mongoClient = null;
      console.warn("[AI Studio] MongoDB connection unavailable — using offline empty dataset:", error instanceof Error ? error.message : String(error));
      throw error;
    }
  }
  return mongoClient;
}

function buildEmptyFeaturesCache() {
  const jsonString = JSON.stringify({
    success: true,
    count: 0,
    features: [],
    offline: true
  });
  return {
    gzip: zlib.gzipSync(jsonString),
    count: 0,
    offline: true
  };
}

// Enable JSON parser
app.use(express.json());

// API: Debug MongoDB schema
app.get("/api/debug", async (req, res) => {
  if (!isMongoConfigured) {
    return res.json({
      success: true,
      totalCount: 0,
      sample: [],
      detectedLayers: {
        propertiesLayer: [],
        properties_capLayer: [],
        rootLayer: []
      },
      offline: true
    });
  }
  try {
    const client = await getMongoClient();
    const db = client.db(MONGODB_DB!);
    const collection = db.collection(MONGODB_COLLECTION!);
    
    // Get total document count
    const totalCount = await collection.countDocuments();
    
    // Fetch a sample of 5 documents to inspect
    const sample = await collection.find({}).limit(5).toArray();
    
    // Analyze fields and distinct layers/types if present
    const distinctLayers = await collection.distinct("properties.layer").catch(() => []);
    const alternativeLayers = await collection.distinct("properties.Layer").catch(() => []);
    const rawDistinctLayers = await collection.distinct("layer").catch(() => []);
    
    res.json({
      success: true,
      totalCount,
      sample,
      detectedLayers: {
        propertiesLayer: distinctLayers,
        properties_capLayer: alternativeLayers,
        rootLayer: rawDistinctLayers
      }
    });
  } catch (error: any) {
    console.warn("[AI Studio] Database offline — returning mock empty debug response:", error.message || error);
    res.json({
      success: true,
      totalCount: 0,
      sample: [],
      detectedLayers: {
        propertiesLayer: [],
        properties_capLayer: [],
        rootLayer: []
      },
      offline: true
    });
  }
});

let cachedFeaturesResponse: any = null;
let isFetching = false;
let fetchPromise: Promise<any> | null = null;
let cachedDocCount = 0;
let lastCacheTime = 0;
const CACHE_TTL = 30000; // 30 seconds TTL fallback

async function fetchAndProcessFeatures(force = false) {
  if (!isMongoConfigured) {
    if (!mongoOfflineWarningLogged) {
      console.warn("[AI Studio] MongoDB not configured — returning mock empty GIS dataset.");
      mongoOfflineWarningLogged = true;
    }
    return buildEmptyFeaturesCache();
  }

  const now = Date.now();
  let dbChanged = false;
  
  try {
    const client = await getMongoClient();
    const db = client.db(MONGODB_DB!);
    const collection = db.collection(MONGODB_COLLECTION!);
    
    // Quick, lightweight check to count the documents (layers) in the collection
    const currentDocCount = await collection.countDocuments().catch(() => 0);
    if (currentDocCount !== cachedDocCount) {
      dbChanged = true;
      console.log(`[Cache Invalidation] Database document count changed from ${cachedDocCount} to ${currentDocCount}. Forcing refresh.`);
    }
  } catch (err) {
    console.warn("[AI Studio] Database offline — returning mock empty GIS dataset.");
    return buildEmptyFeaturesCache();
  }

  if (cachedFeaturesResponse && !force && !dbChanged && (now - lastCacheTime < CACHE_TTL)) {
    return cachedFeaturesResponse;
  }
  
  if (isFetching && fetchPromise) {
    return fetchPromise;
  }
  
  isFetching = true;
  fetchPromise = (async () => {
    try {
      const client = await getMongoClient();
      const db = client.db(MONGODB_DB!);
      const collection = db.collection(MONGODB_COLLECTION!);
      
      console.log("Fetching GIS features from MongoDB Atlas via cursor to save memory...");
      const cursor = collection.find({});
      
      const features: any[] = [];
      let processedCount = 0;
      let totalDocCount = 0;
      const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));
      
      while (await cursor.hasNext()) {
        const doc = await cursor.next();
        if (!doc) continue;
        totalDocCount++;
        
        // Determine layer name robustly:
        let layerName = "Unassigned";
        if (Array.isArray(doc.features)) {
          layerName = doc.name || doc.Layer || doc.layer || "Unassigned";
        } else {
          layerName = doc.layer || doc.Layer || doc.properties?.layer || doc.properties?.Layer || doc.name || "Unassigned";
        }

        if (layerName === "Health-Ayurvedic-Centres") {
          continue;
        }
        
        if (Array.isArray(doc.features)) {
          for (let j = 0; j < doc.features.length; j++) {
            const feat = doc.features[j];
            const projectedGeom = feat.geometry ? {
              ...feat.geometry,
              coordinates: projectCoordinates(feat.geometry.coordinates)
            } : null;
            
            features.push({
              id: feat.id || `${doc._id.toString()}-${j}`,
              type: "Feature",
              geometry: projectedGeom,
              properties: {
                ...feat.properties,
                layer: layerName,
                name: feat.properties?.name || feat.properties?.Name || feat.properties?.village_name || feat.properties?.Village_Name || ""
              }
            });
            
            processedCount++;
            if (processedCount % 500 === 0) {
              await yieldEventLoop();
            }
          }
        } else if (doc.type === "Feature" || (doc.geometry && doc.properties)) {
          const projectedGeom = doc.geometry ? {
            ...doc.geometry,
            coordinates: projectCoordinates(doc.geometry.coordinates)
          } : null;

          features.push({
            id: doc._id.toString(),
            type: "Feature",
            geometry: projectedGeom,
            properties: {
              ...doc.properties,
              layer: layerName,
              name: doc.properties?.name || doc.properties?.Name || doc.properties?.village_name || doc.properties?.Village_Name || ""
            }
          });
          
          processedCount++;
          if (processedCount % 500 === 0) {
            await yieldEventLoop();
          }
        } else {
          const geometry = doc.geometry || (doc.coordinates ? { type: doc.geom_type || "Point", coordinates: doc.coordinates } : null);
          if (geometry) {
            const projectedGeom = {
              ...geometry,
              coordinates: projectCoordinates(geometry.coordinates)
            };

            features.push({
              id: doc._id.toString(),
              type: "Feature",
              geometry: projectedGeom,
              properties: {
                ...doc,
                layer: layerName,
                name: doc.name || doc.Name || doc.village_name || doc.Village_Name || ""
              }
            });
          }
          
          processedCount++;
          if (processedCount % 500 === 0) {
            await yieldEventLoop();
          }
        }
      }
      
      console.log(`Successfully processed ${features.length} features. Compressing to Gzip to save memory and network bandwidth...`);
      const jsonString = JSON.stringify({
        success: true,
        count: features.length,
        features
      });
      
      const gzipBuffer = zlib.gzipSync(jsonString);
      
      cachedFeaturesResponse = {
        gzip: gzipBuffer,
        count: features.length
      };
      
      cachedDocCount = totalDocCount;
      lastCacheTime = Date.now();
      
      console.log(`Successfully fetched, cached and compressed ${features.length} features across ${totalDocCount} layers. Gzip size: ${(gzipBuffer.length / (1024 * 1024)).toFixed(2)} MB.`);
      return cachedFeaturesResponse;
    } catch (error) {
      console.error("Error fetching and processing GIS features:", error);
      throw error;
    } finally {
      isFetching = false;
      fetchPromise = null;
    }
  })();
  
  return fetchPromise;
}

// Background pre-fetch on startup to warm up the cache
if (isMongoConfigured) {
  fetchAndProcessFeatures().catch((err) => {
    console.warn("Failed background pre-fetch on startup:", err?.message || err);
  });
}

// API: Get all features
app.get("/api/features", async (req, res) => {
  try {
    const force = req.query.force === "true";
    const cacheData = await fetchAndProcessFeatures(force);
    
    // Check if client supports Gzip compression
    const acceptEncoding = req.headers["accept-encoding"] || "";
    if (acceptEncoding.includes("gzip")) {
      res.set({
        "Content-Encoding": "gzip",
        "Content-Type": "application/json"
      });
      res.send(cacheData.gzip);
    } else {
      const decompressed = zlib.gunzipSync(cacheData.gzip);
      res.set("Content-Type", "application/json");
      res.send(decompressed);
    }
  } catch (error: any) {
    console.warn("[AI Studio] Database offline — returning mock empty features response:", error?.message || error);
    const emptyCache = buildEmptyFeaturesCache();
    const acceptEncoding = req.headers["accept-encoding"] || "";
    if (acceptEncoding.includes("gzip")) {
      res.set({
        "Content-Encoding": "gzip",
        "Content-Type": "application/json"
      });
      res.send(emptyCache.gzip);
    } else {
      res.set("Content-Type", "application/json");
      res.send(zlib.gunzipSync(emptyCache.gzip));
    }
  }
});

let bhuvanOfflineUntil = 0;

interface CachedTile {
  buffer: Buffer;
  contentType: string;
}

const TILE_CACHE_LIMIT = 400;
const tileMemoryCache = new Map<string, CachedTile>();

function getCachedTile(key: string): CachedTile | undefined {
  const entry = tileMemoryCache.get(key);
  if (entry) {
    // Refresh insertion order for basic LRU behavior
    tileMemoryCache.delete(key);
    tileMemoryCache.set(key, entry);
  }
  return entry;
}

function setCachedTile(key: string, value: CachedTile) {
  if (tileMemoryCache.size >= TILE_CACHE_LIMIT) {
    const oldestKey = tileMemoryCache.keys().next().value;
    if (oldestKey) tileMemoryCache.delete(oldestKey);
  }
  tileMemoryCache.set(key, value);
}

const VALID_TILE_COORD = /^\d{1,7}$/;

const TILE_PROVIDER_URLS: Record<string, (z: string, x: string, y: string) => string[]> = {
  osm: (z, x, y) => [
    `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
    `https://a.basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`,
  ],
  light: (z, x, y) => [
    `https://a.basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
    `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  ],
  dark: (z, x, y) => [
    `https://a.basemaps.cartocdn.com/dark_all/${z}/${x}/${y}.png`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
  ],
  satellite: (z, x, y) => [
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
  ],
  terrain: (z, x, y) => [
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
    `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  ],
  bhuvan: (z, x, y) => [
    ...(Date.now() >= bhuvanOfflineUntil
      ? [`http://bhuvan-vec1.nrsc.gov.in/bhuvan/gts/vector/${z}/${x}/${y}.png`]
      : []),
    `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
  ],
};

async function fetchTileFromProvider(
  provider: string,
  z: string,
  x: string,
  y: string,
  res: express.Response
) {
  if (!VALID_TILE_COORD.test(z) || !VALID_TILE_COORD.test(x) || !VALID_TILE_COORD.test(y)) {
    return res.status(400).send("Invalid tile coordinates");
  }
  const urlBuilder = TILE_PROVIDER_URLS[provider];
  if (!urlBuilder) {
    return res.status(400).send("Unknown tile provider");
  }

  const cacheKey = `${provider}/${z}/${x}/${y}`;
  const cached = getCachedTile(cacheKey);
  if (cached) {
    res.set("Content-Type", cached.contentType);
    res.set("Cache-Control", "public, max-age=86400");
    return res.send(cached.buffer);
  }

  const candidates = urlBuilder(z, x, y);
  for (const url of candidates) {
    const isBhuvan = url.includes("bhuvan-vec1.nrsc.gov.in");
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(isBhuvan ? 2000 : 5000),
        headers: isBhuvan
          ? {
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              "Referer": "http://bhuvan.nrsc.gov.in/",
              "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            }
          : {
              "User-Agent": "DistrictPithoragarhGIS/1.0 (+https://www.openstreetmap.org/)",
              "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
            },
      });
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const contentType = response.headers.get("content-type") || "image/png";
        if (buffer.length > 0) {
          setCachedTile(cacheKey, { buffer, contentType });
          res.set("Content-Type", contentType);
          res.set("Cache-Control", "public, max-age=86400");
          return res.send(buffer);
        }
      }
      if (isBhuvan) {
        bhuvanOfflineUntil = Date.now() + 60_000;
      }
    } catch {
      if (isBhuvan) {
        bhuvanOfflineUntil = Date.now() + 60_000;
      }
    }
  }

  return res.status(502).send("Tile service unavailable");
}

// Unified same-origin tile proxy (prevents iframe/firewall/Referer blocks)
app.get("/api/tiles/:provider/:z/:x/:y", async (req, res) => {
  const { provider, z, x, y } = req.params;
  return fetchTileFromProvider(provider, z, x, y, res);
});

// Legacy Bhuvan tile proxy route kept for compatibility
app.get("/api/bhuvan-tiles/:z/:x/:y", async (req, res) => {
  const { z, x, y } = req.params;
  return fetchTileFromProvider("bhuvan", z, x, y, res);
});

// Express error middleware to handle MongoDB offline errors gracefully
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (
    err?.name === "MongoNetworkError" ||
    err?.name === "MongoServerSelectionError" ||
    err?.name === "MongoParseError" ||
    err?.name === "MongooseError" ||
    err?.message?.includes("buffering timed out")
  ) {
    console.warn("[AI Studio] Database offline — returning mock empty response");
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? { success: true, count: 0, features: [], offline: true } : {});
    }
    return res.status(503).json({ error: "Service temporarily unavailable (database offline)" });
  }
  next(err);
});

async function startServer() {
  // Vite dev server middleware integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server starting on http://0.0.0.0:${PORT} debug ready at /api/debug`);
  });
}

startServer();
