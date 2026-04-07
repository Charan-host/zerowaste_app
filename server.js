const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = Number(process.env.PORT || 8000);
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

const defaultState = {
  shelfLifePresets: {
    Bananas: {
      days: 4,
      storage: "Counter",
      description: "Auto-applies a 4 day shelf life with counter storage."
    },
    Tomatoes: {
      days: 6,
      storage: "Counter",
      description: "Balances ripening room-temp storage with a 6 day freshness window."
    },
    Spinach: {
      days: 5,
      storage: "Fridge",
      description: "Short leafy-greens life, prioritized for fast recipe rescue."
    },
    Yogurt: {
      days: 8,
      storage: "Fridge",
      description: "Packaged dairy item suited for scanner intake and gentle reminders."
    },
    Bread: {
      days: 5,
      storage: "Pantry",
      description: "Pantry staple with strong rescue potential through partial use."
    }
  },
  recipeLibrary: [
    {
      title: "Emergency Market Bowl",
      match: ["spinach", "tomatoes", "bread"],
      description: "Saute the urgent greens and tomatoes, then serve over toasted bread with olive oil and herbs."
    },
    {
      title: "Sunrise Smoothie Rescue",
      match: ["bananas", "yogurt"],
      description: "Blend ripe bananas with yogurt and cinnamon to rescue produce right before spoilage."
    },
    {
      title: "Crisp Tomato Toast",
      match: ["tomatoes", "bread"],
      description: "Layer chopped tomatoes over garlic toast for a fast use-soon lunch."
    },
    {
      title: "Fridge-Cleanout Parfait",
      match: ["yogurt", "bananas"],
      description: "Use yogurt as the base, add sliced bananas, nuts, and any remaining fruit for a no-waste breakfast."
    },
    {
      title: "Wilted Greens Pasta",
      match: ["spinach", "tomatoes"],
      description: "Fold spinach and tomatoes into hot pasta with butter and chili for a quick dinner rescue."
    }
  ],
  packagedCatalog: {
    "YOGURT-001": {
      name: "Yogurt",
      quantity: 1,
      unit: "cup",
      shelfLifeDays: 8,
      storageLocation: "Fridge",
      estimatedValue: 1.8
    },
    "MILK-001": {
      name: "Milk",
      quantity: 1,
      unit: "bottle",
      shelfLifeDays: 6,
      storageLocation: "Fridge",
      estimatedValue: 2.9
    },
    "BREAD-001": {
      name: "Bread",
      quantity: 1,
      unit: "loaf",
      shelfLifeDays: 5,
      storageLocation: "Pantry",
      estimatedValue: 2.4
    }
  },
  inventory: [],
  behaviorModel: {
    consumedCount: 0,
    partialUses: 0,
    expiredCount: 0,
    habitConfidence: 0,
    averageConsumptionDays: 0
  }
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApiRequest(req, res, url);
      return;
    }

    await serveStatic(req, res, url);
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`ZeroWaste server running at http://localhost:${PORT}`);
});

async function handleApiRequest(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true, service: "zerowaste-api" });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/state") {
    sendJson(res, 200, await readStore());
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/items") {
    try {
      const payload = await readJsonBody(req);
      const state = await readStore();
      const item = buildItemFromPayload(payload, state.shelfLifePresets);
      state.inventory.unshift(item);
      syncBehaviorModel(state);
      await writeStore(state);
      sendJson(res, 200, state);
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid item payload" });
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/scan") {
    try {
      const payload = await readJsonBody(req);
      const state = await readStore();
      const code = String(payload.code || "").trim();
      const catalogEntry = state.packagedCatalog[code];

      if (!catalogEntry) {
        sendJson(res, 404, { error: "Unknown scan code", code });
        return;
      }

      state.inventory.unshift(buildCatalogItem(catalogEntry));
      syncBehaviorModel(state);
      await writeStore(state);
      sendJson(res, 200, state);
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid scan payload" });
    }
    return;
  }

  const itemActionMatch = url.pathname.match(/^\/api\/items\/(\d+)\/(consume|partial)$/);
  if (req.method === "POST" && itemActionMatch) {
    const [, rawId, action] = itemActionMatch;
    const itemId = Number(rawId);
    const state = await readStore();
    const itemIndex = state.inventory.findIndex((item) => item.id === itemId);

    if (itemIndex < 0) {
      sendJson(res, 404, { error: "Item not found" });
      return;
    }

    if (action === "consume") {
      state.inventory.splice(itemIndex, 1);
      state.behaviorModel.consumedCount += 1;
    } else {
      const current = state.inventory[itemIndex];
      current.quantity = Math.max(0.5, Math.round((Number(current.quantity) / 2) * 2) / 2);
      state.behaviorModel.partialUses += 1;
    }

    syncBehaviorModel(state);
    await writeStore(state);
    sendJson(res, 200, state);
    return;
  }

  sendJson(res, 404, { error: "Route not found" });
}

async function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }

  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = path.normalize(path.join(ROOT_DIR, requestedPath));

  if (!safePath.startsWith(ROOT_DIR) || safePath.startsWith(DATA_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  try {
    const file = await fs.readFile(safePath);
    const ext = path.extname(safePath).toLowerCase();
    const headers = { "Content-Type": contentTypes[ext] || "application/octet-stream" };
    if (ext === ".html") {
      headers["Cache-Control"] = "no-cache";
    }
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : file);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    throw error;
  }
}

async function ensureStoreFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(STORE_FILE);
  } catch {
    await writeStore(defaultState);
  }
}

async function readStore() {
  await ensureStoreFile();
  const raw = await fs.readFile(STORE_FILE, "utf8");
  const state = JSON.parse(raw);
  syncBehaviorModel(state);
  return state;
}

async function writeStore(state) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_FILE, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

async function readJsonBody(req) {
  const chunks = [];
  let totalSize = 0;

  for await (const chunk of req) {
    totalSize += chunk.length;
    if (totalSize > 1024 * 1024) {
      throw new Error("Request body too large");
    }
    chunks.push(chunk);
  }

  const body = Buffer.concat(chunks).toString("utf8").trim();
  if (!body) {
    return {};
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Invalid JSON body");
  }
}

function buildItemFromPayload(payload, presets) {
  const name = capitalizeWords(String(payload.name || "").trim());
  if (!name) {
    throw new Error("Item name is required");
  }

  const preset = presets[name];
  const quantity = Number(payload.quantity || 1);
  const purchaseDate = validDateString(payload.purchaseDate) ? payload.purchaseDate : todayString();
  const unit = String(payload.unit || "pcs");
  const storageLocation = String(payload.storageLocation || preset?.storage || "Pantry");
  const shelfLifeDays = Number(payload.shelfLifeDays || preset?.days || 5);
  const estimatedValue = Number(payload.estimatedValue || estimateItemValue(name));

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Quantity must be greater than zero");
  }

  if (!Number.isFinite(shelfLifeDays) || shelfLifeDays < 1) {
    throw new Error("Shelf life must be at least 1 day");
  }

  if (!Number.isFinite(estimatedValue) || estimatedValue < 0) {
    throw new Error("Estimated value must be zero or greater");
  }

  return {
    id: Date.now() + Math.floor(Math.random() * 100000),
    name,
    quantity,
    unit,
    purchaseDate,
    shelfLifeDays,
    storageLocation,
    estimatedValue
  };
}

function buildCatalogItem(entry) {
  return {
    id: Date.now() + Math.floor(Math.random() * 100000),
    name: entry.name,
    quantity: entry.quantity,
    unit: entry.unit,
    purchaseDate: todayString(),
    shelfLifeDays: entry.shelfLifeDays,
    storageLocation: entry.storageLocation,
    estimatedValue: entry.estimatedValue
  };
}

function syncBehaviorModel(state) {
  const behavior = state.behaviorModel || (state.behaviorModel = {});
  const inventory = Array.isArray(state.inventory) ? state.inventory : [];
  const consumedCount = Number(behavior.consumedCount || 0);
  const partialUses = Number(behavior.partialUses || 0);
  const expiredCount = Number(behavior.expiredCount || 0);
  const activityCount = consumedCount + partialUses + inventory.length;

  if (activityCount === 0) {
    behavior.habitConfidence = 0;
    behavior.averageConsumptionDays = 0;
    behavior.consumedCount = 0;
    behavior.partialUses = 0;
    behavior.expiredCount = expiredCount;
    return;
  }

  const avgShelfLife = inventory.length > 0
    ? inventory.reduce((sum, item) => sum + Number(item.shelfLifeDays || 0), 0) / inventory.length
    : 4;

  behavior.consumedCount = consumedCount;
  behavior.partialUses = partialUses;
  behavior.expiredCount = expiredCount;
  behavior.habitConfidence = Number(Math.min(0.96, 0.12 + activityCount * 0.045).toFixed(2));
  behavior.averageConsumptionDays = Number(Math.max(1, Math.min(7, avgShelfLife * 0.75)).toFixed(1));
}

function validDateString(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function capitalizeWords(value) {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function estimateItemValue(itemName) {
  const values = {
    Bananas: 1.2,
    Tomatoes: 1.5,
    Spinach: 3.6,
    Yogurt: 1.8,
    Bread: 2.4,
    Milk: 2.9
  };

  return values[itemName] || 2.2;
}

function todayString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}
