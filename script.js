let shelfLifePresets = {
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
};

let recipeLibrary = [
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
];

let packagedCatalog = {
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
};

let inventory = [];

const behaviorModel = {
  consumedCount: 0,
  partialUses: 0,
  expiredCount: 0,
  habitConfidence: 0,
  averageConsumptionDays: 0
};

const els = {
  purchaseDate: document.querySelector("#purchaseDate"),
  foodForm: document.querySelector("#foodForm"),
  foodName: document.querySelector("#foodName"),
  foodQuantity: document.querySelector("#foodQuantity"),
  foodUnit: document.querySelector("#foodUnit"),
  shelfLifeDays: document.querySelector("#shelfLifeDays"),
  storageLocation: document.querySelector("#storageLocation"),
  presetRow: document.querySelector("#presetRow"),
  presetTitle: document.querySelector("#presetTitle"),
  presetDescription: document.querySelector("#presetDescription"),
  presetLife: document.querySelector("#presetLife"),
  presetStorage: document.querySelector("#presetStorage"),
  inventoryGrid: document.querySelector("#inventoryGrid"),
  recipeFeed: document.querySelector("#recipeFeed"),
  reminderText: document.querySelector("#reminderText"),
  weeklyWastePrediction: document.querySelector("#weeklyWastePrediction"),
  riskScoreValue: document.querySelector("#riskScoreValue"),
  heroRiskScore: document.querySelector("#heroRiskScore"),
  heroSavings: document.querySelector("#heroSavings"),
  heroUrgent: document.querySelector("#heroUrgent"),
  connectionStatus: document.querySelector("#connectionStatus"),
  moneySaved: document.querySelector("#moneySaved"),
  wasteReduced: document.querySelector("#wasteReduced"),
  habitInsight: document.querySelector("#habitInsight"),
  consumptionCadence: document.querySelector("#consumptionCadence"),
  partialLoss: document.querySelector("#partialLoss"),
  rescueOpportunity: document.querySelector("#rescueOpportunity"),
  riskStroke: document.querySelector("#riskStroke"),
  filterButtons: document.querySelectorAll(".filter-button"),
  refreshRecipes: document.querySelector("#refreshRecipes"),
  openScanner: document.querySelector("#openScanner"),
  closeScanner: document.querySelector("#closeScanner"),
  scannerModal: document.querySelector("#scannerModal"),
  scannerVideo: document.querySelector("#scannerVideo"),
  scannerStatus: document.querySelector("#scannerStatus"),
  scannerResult: document.querySelector("#scannerResult"),
  simulateScan: document.querySelector("#simulateScan"),
  mockScanResult: document.querySelector("#mockScanResult")
};

let activeFilter = "all";
let scannerStream = null;
let barcodeDetector = null;
let scanFrameId = null;
let lastScannedValue = "";
let lastScanTimestamp = 0;
let backendAvailable = false;

initialize();

async function initialize() {
  els.purchaseDate.value = todayString();
  await loadBackendState();
  renderPresetChips();
  applyPreset("Bananas");
  renderInventory();
  renderRecipes();
  updateDashboard();
  updateConnectionStatus();
  attachEvents();
}

function attachEvents() {
  els.foodName.addEventListener("input", handlePresetMatch);
  els.foodForm.addEventListener("submit", handleFormSubmit);
  els.refreshRecipes.addEventListener("click", renderRecipes);

  els.filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      els.filterButtons.forEach((entry) => entry.classList.remove("active"));
      button.classList.add("active");
      renderInventory();
    });
  });

  els.openScanner.addEventListener("click", openScannerModal);
  els.simulateScan.addEventListener("click", openScannerModal);
  els.closeScanner.addEventListener("click", closeScannerModal);
  els.scannerModal.addEventListener("click", (event) => {
    if (event.target === els.scannerModal) {
      closeScannerModal();
    }
  });
  els.mockScanResult.addEventListener("click", async () => {
    await addCatalogItem("YOGURT-001");
    els.scannerResult.textContent = "Sample scan added: YOGURT-001";
    els.scannerResult.classList.add("detected");
    closeScannerModal();
  });
}

async function loadBackendState() {
  if (!window.location.protocol.startsWith("http")) {
    backendAvailable = false;
    return;
  }

  const state = await backendRequest("/api/state", { method: "GET" }, false);
  if (state) {
    applyServerState(state);
    backendAvailable = true;
    return;
  }

  backendAvailable = false;
}

function applyServerState(state) {
  if (state.shelfLifePresets) {
    shelfLifePresets = state.shelfLifePresets;
  }

  if (state.recipeLibrary) {
    recipeLibrary = state.recipeLibrary;
  }

  if (state.packagedCatalog) {
    packagedCatalog = state.packagedCatalog;
  }

  if (Array.isArray(state.inventory)) {
    inventory = state.inventory;
  }

  if (state.behaviorModel) {
    Object.assign(behaviorModel, state.behaviorModel);
  }

  syncBehaviorModel();
}

async function backendRequest(url, options = {}, markOfflineOnFailure = true) {
  try {
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      ...options
    });

    if (!response.ok) {
      throw new Error(`Request failed with ${response.status}`);
    }

    const payload = await response.json();
    backendAvailable = true;
    updateConnectionStatus();
    return payload;
  } catch (error) {
    if (markOfflineOnFailure) {
      backendAvailable = false;
      updateConnectionStatus();
    }

    return null;
  }
}

function updateConnectionStatus() {
  if (!els.connectionStatus) {
    return;
  }

  els.connectionStatus.classList.remove("online", "offline");

  if (backendAvailable) {
    els.connectionStatus.textContent = "Backend Connected";
    els.connectionStatus.classList.add("online");
    return;
  }

  if (!window.location.protocol.startsWith("http")) {
    els.connectionStatus.textContent = "Local Demo Mode";
    els.connectionStatus.classList.add("offline");
    return;
  }

  els.connectionStatus.textContent = "Backend Offline";
  els.connectionStatus.classList.add("offline");
}

function renderPresetChips() {
  els.presetRow.innerHTML = "";

  Object.keys(shelfLifePresets).forEach((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "preset-chip";
    button.textContent = name;
    button.addEventListener("click", () => applyPreset(name));
    els.presetRow.appendChild(button);
  });
}

function applyPreset(name) {
  const preset = shelfLifePresets[name];
  if (!preset) {
    return;
  }

  els.foodName.value = name;
  els.shelfLifeDays.value = preset.days;
  els.storageLocation.value = preset.storage;
  els.presetTitle.textContent = name;
  els.presetDescription.textContent = preset.description;
  els.presetLife.textContent = `${preset.days} days`;
  els.presetStorage.textContent = preset.storage;

  document.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.textContent === name);
  });
}

function handlePresetMatch(event) {
  const normalized = capitalizeWords(event.target.value.trim());
  const preset = shelfLifePresets[normalized];

  document.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.textContent === normalized);
  });

  if (preset) {
    els.shelfLifeDays.value = preset.days;
    els.storageLocation.value = preset.storage;
    els.presetTitle.textContent = normalized;
    els.presetDescription.textContent = preset.description;
    els.presetLife.textContent = `${preset.days} days`;
    els.presetStorage.textContent = preset.storage;
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const itemName = capitalizeWords(els.foodName.value.trim());
  if (!itemName) {
    return;
  }

  const itemPayload = {
    name: itemName,
    quantity: Number(els.foodQuantity.value),
    unit: els.foodUnit.value,
    purchaseDate: els.purchaseDate.value,
    shelfLifeDays: Number(els.shelfLifeDays.value),
    storageLocation: els.storageLocation.value,
    estimatedValue: estimateItemValue(itemName)
  };

  if (backendAvailable) {
    const state = await backendRequest("/api/items", {
      method: "POST",
      body: JSON.stringify(itemPayload)
    });

    if (state) {
      applyServerState(state);
    } else {
      addItemLocally(itemPayload);
    }
  } else {
    addItemLocally(itemPayload);
  }

  els.foodForm.reset();
  els.purchaseDate.value = todayString();
  applyPreset("Bananas");
  renderInventory();
  renderRecipes();
  updateDashboard();
}

function renderInventory() {
  els.inventoryGrid.innerHTML = "";

  const sorted = inventory
    .map((item) => ({ ...item, ...evaluateItem(item) }))
    .sort((a, b) => statusRank(a.status) - statusRank(b.status) || a.daysLeft - b.daysLeft);

  const visibleItems = activeFilter === "all"
    ? sorted
    : sorted.filter((item) => item.status === activeFilter);

  if (visibleItems.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "inventory-empty";
    emptyState.textContent = "No items match this filter. Try another status or add a new ingredient above.";
    els.inventoryGrid.appendChild(emptyState);
    return;
  }

  visibleItems.forEach((item) => {
    const card = document.createElement("article");
    card.className = `inventory-item ${item.status}`;
    card.innerHTML = `
      <header>
        <div>
          <span class="mini-label">${escapeHtml(item.storageLocation)}</span>
          <h3>${escapeHtml(item.name)}</h3>
        </div>
        <span class="status-dot ${item.status}" aria-hidden="true"></span>
      </header>
      <div class="item-meta">
        <span class="meta-pill">${escapeHtml(String(item.quantity))} ${escapeHtml(item.unit)}</span>
        <span class="meta-pill">${labelForStatus(item.status)}</span>
        <span class="meta-pill">${daysLeftLabel(item.daysLeft)}</span>
      </div>
      <p>${escapeHtml(item.message)}</p>
      <div class="item-actions">
        <button class="consume-button" data-id="${item.id}" data-action="consume">Mark as Consumed</button>
        <button class="partial-button" data-id="${item.id}" data-action="partial">Use 50%</button>
      </div>
    `;

    els.inventoryGrid.appendChild(card);
  });

  els.inventoryGrid.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", handleInventoryAction);
  });
}

function renderRecipes() {
  els.recipeFeed.innerHTML = "";

  if (inventory.length === 0) {
    const emptyRecipe = document.createElement("article");
    emptyRecipe.className = "recipe-item";
    emptyRecipe.innerHTML = `
      <span class="mini-label">Recipe suggestions</span>
      <h3>Add ingredients to unlock rescue meals</h3>
      <p>Once you track inventory, ZeroWaste will suggest recipes using items marked Urgent or Use Soon.</p>
    `;
    els.recipeFeed.appendChild(emptyRecipe);
    return;
  }

  const priorityItems = inventory
    .map((item) => ({ ...item, ...evaluateItem(item) }))
    .filter((item) => item.status === "urgent" || item.status === "use-soon")
    .map((item) => item.name.toLowerCase());

  const matches = recipeLibrary
    .map((recipe) => ({
      ...recipe,
      score: recipe.match.filter((ingredient) => priorityItems.includes(ingredient)).length
    }))
    .filter((recipe) => recipe.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (matches.length === 0) {
    const waitingRecipe = document.createElement("article");
    waitingRecipe.className = "recipe-item";
    waitingRecipe.innerHTML = `
      <span class="mini-label">No urgent matches</span>
      <h3>Your inventory is stable right now</h3>
      <p>Recipe suggestions will appear here when ingredients move into the Use Soon or Urgent window.</p>
    `;
    els.recipeFeed.appendChild(waitingRecipe);
    return;
  }

  matches.forEach((recipe) => {
    const item = document.createElement("article");
    item.className = "recipe-item";
    const tags = recipe.match.map((ingredient) => `<span>${escapeHtml(capitalizeWords(ingredient))}</span>`).join("");
    item.innerHTML = `
      <span class="mini-label">${recipe.score > 1 ? "Strong rescue match" : "Suggested rescue meal"}</span>
      <h3>${escapeHtml(recipe.title)}</h3>
      <div class="recipe-tags">${tags}</div>
      <p>${escapeHtml(recipe.description)}</p>
    `;
    els.recipeFeed.appendChild(item);
  });
}

function updateDashboard() {
  const evaluated = inventory.map((item) => ({ ...item, ...evaluateItem(item) }));
  const urgentCount = evaluated.filter((item) => item.status === "urgent" || item.status === "expired").length;
  const atRiskValue = evaluated
    .filter((item) => item.status === "urgent" || item.status === "expired" || item.status === "use-soon")
    .reduce((sum, item) => sum + item.estimatedValue, 0);
  const totalValue = evaluated.reduce((sum, item) => sum + item.estimatedValue, 0);
  const baseScore = Math.min(95, Math.round(((atRiskValue / Math.max(totalValue, 1)) * 60) + (behaviorModel.expiredCount * 7) + (behaviorModel.partialUses * 2.3)));
  const moneySaved = Math.max(0, Math.round((behaviorModel.consumedCount * 3.6 + totalValue * 0.45) * 10) / 10);
  const wasteReducedKg = Math.max(0, Math.round((behaviorModel.consumedCount * 0.74) * 10) / 10);
  const partialLoss = Math.round((behaviorModel.partialUses / Math.max(behaviorModel.consumedCount + behaviorModel.expiredCount, 1)) * 100);
  const rescueMeals = inventory.length === 0 ? 0 : Math.max(1, Math.ceil(urgentCount / 2));
  const habitConfidence = inventory.length === 0 && behaviorModel.consumedCount === 0
    ? 0
    : Math.round(behaviorModel.habitConfidence * 100);

  els.riskScoreValue.textContent = String(baseScore);
  els.heroRiskScore.textContent = `${baseScore}%`;
  els.heroSavings.textContent = `$${moneySaved.toFixed(0)}`;
  els.heroUrgent.textContent = String(urgentCount);
  els.moneySaved.textContent = `$${moneySaved.toFixed(2)}`;
  els.wasteReduced.textContent = `${wasteReducedKg.toFixed(1)} kg`;
  els.habitInsight.textContent = `${habitConfidence}% habit confidence`;
  els.consumptionCadence.textContent = `${behaviorModel.averageConsumptionDays.toFixed(1)} days`;
  els.partialLoss.textContent = `${partialLoss}%`;
  els.rescueOpportunity.textContent = `${rescueMeals} meals queued`;
  els.reminderText.textContent = urgentCount > 0
    ? `${urgentCount} gentle nudges due before dinner.`
    : "No reminders yet. Add your first items to begin tracking.";
  els.weeklyWastePrediction.textContent = `$${atRiskValue.toFixed(2)} at risk`;

  const circumference = 2 * Math.PI * 56;
  const dashOffset = circumference - (baseScore / 100) * circumference;
  els.riskStroke.style.strokeDasharray = `${circumference}`;
  els.riskStroke.style.strokeDashoffset = `${dashOffset}`;
}

async function handleInventoryAction(event) {
  const itemId = Number(event.currentTarget.dataset.id);
  const action = event.currentTarget.dataset.action;

  if (backendAvailable) {
    const state = await backendRequest(`/api/items/${itemId}/${action}`, {
      method: "POST",
      body: JSON.stringify({})
    });

    if (state) {
      applyServerState(state);
      renderInventory();
      renderRecipes();
      updateDashboard();
      return;
    }
  }

  if (action === "consume") {
    consumeItemLocally(itemId);
  }

  if (action === "partial") {
    partialItemLocally(itemId);
  }

  renderInventory();
  renderRecipes();
  updateDashboard();
}

function evaluateItem(item) {
  const daysLeft = calculateDaysLeft(item.purchaseDate, item.shelfLifeDays);
  const status = statusFromDays(daysLeft);

  return {
    daysLeft,
    status,
    message: messageForItem(item.name, status, daysLeft, item.storageLocation)
  };
}

function statusFromDays(daysLeft) {
  if (daysLeft < 0) {
    return "expired";
  }
  if (daysLeft <= 1) {
    return "urgent";
  }
  if (daysLeft <= 3) {
    return "use-soon";
  }
  return "fresh";
}

function messageForItem(name, status, daysLeft, storageLocation) {
  const messages = {
    fresh: `${name} is stable in the ${storageLocation}. Current behavior suggests low loss risk.`,
    "use-soon": `${name} should move into your next meal plan. A reminder has been scheduled.`,
    urgent: `${name} is approaching spoilage. Prioritize it in the next 24 hours.`,
    expired: `${name} has crossed its ideal window. Review disposal or confirm if still usable.`
  };

  const base = messages[status];
  if (status === "use-soon" || status === "urgent") {
    return `${base} ${daysLeftLabel(daysLeft)} remaining.`;
  }

  return base;
}

function calculateDaysLeft(purchaseDate, shelfLifeDays) {
  const start = new Date(`${purchaseDate}T00:00:00`);
  const today = new Date(`${todayString()}T00:00:00`);
  const diffDays = Math.floor((today - start) / (1000 * 60 * 60 * 24));
  return shelfLifeDays - diffDays;
}

function handlePresetFromItem(name) {
  const preset = shelfLifePresets[capitalizeWords(name)];
  return preset ? preset.days : 5;
}

function createItem(name, quantity, unit, purchaseDate, shelfLifeDays, storageLocation, estimatedValue) {
  return {
    id: Date.now() + Math.floor(Math.random() * 10000),
    name,
    quantity,
    unit,
    purchaseDate,
    shelfLifeDays: shelfLifeDays || handlePresetFromItem(name),
    storageLocation,
    estimatedValue
  };
}

function addItemLocally(itemPayload) {
  inventory.unshift(
    createItem(
      itemPayload.name,
      itemPayload.quantity,
      itemPayload.unit,
      itemPayload.purchaseDate,
      itemPayload.shelfLifeDays,
      itemPayload.storageLocation,
      itemPayload.estimatedValue
    )
  );
  syncBehaviorModel();
}

function consumeItemLocally(itemId) {
  const itemIndex = inventory.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return;
  }

  inventory.splice(itemIndex, 1);
  behaviorModel.consumedCount += 1;
  syncBehaviorModel();
}

function partialItemLocally(itemId) {
  const itemIndex = inventory.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return;
  }

  inventory[itemIndex].quantity = Math.max(0.5, roundToHalf(inventory[itemIndex].quantity / 2));
  behaviorModel.partialUses += 1;
  syncBehaviorModel();
}

function labelForStatus(status) {
  return {
    fresh: "Fresh",
    "use-soon": "Use Soon",
    urgent: "Urgent",
    expired: "Expired"
  }[status];
}

function daysLeftLabel(daysLeft) {
  if (daysLeft < 0) {
    return `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"} overdue`;
  }
  if (daysLeft === 0) {
    return "Last ideal day";
  }
  return `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`;
}

function statusRank(status) {
  return {
    urgent: 0,
    expired: 1,
    "use-soon": 2,
    fresh: 3
  }[status];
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

function capitalizeWords(value) {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function roundToHalf(value) {
  return Math.round(value * 2) / 2;
}

function todayString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function syncBehaviorModel() {
  const activityCount = behaviorModel.consumedCount + behaviorModel.partialUses + inventory.length;

  if (activityCount === 0) {
    behaviorModel.habitConfidence = 0;
    behaviorModel.averageConsumptionDays = 0;
    return;
  }

  const avgShelfLife = inventory.length > 0
    ? inventory.reduce((sum, item) => sum + Number(item.shelfLifeDays || 0), 0) / inventory.length
    : 4;

  behaviorModel.habitConfidence = Number(Math.min(0.96, 0.12 + activityCount * 0.045).toFixed(2));
  behaviorModel.averageConsumptionDays = Number(Math.max(1, Math.min(7, avgShelfLife * 0.75)).toFixed(1));
}

function openScannerModal() {
  els.scannerModal.classList.remove("hidden");
  els.scannerModal.setAttribute("aria-hidden", "false");
  startScanner();
}

function closeScannerModal() {
  els.scannerModal.classList.add("hidden");
  els.scannerModal.setAttribute("aria-hidden", "true");
  stopScanner();
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function startScanner() {
  if (scannerStream) {
    els.scannerStatus.textContent = "Camera is live. Point it at a package QR code or barcode.";
    els.scannerVideo.classList.remove("hidden");
    return;
  }

  els.scannerResult.textContent = "No code detected yet.";
  els.scannerResult.classList.remove("detected");
  els.scannerStatus.textContent = "Requesting camera access...";
  lastScannedValue = "";
  lastScanTimestamp = 0;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    els.scannerVideo.classList.add("hidden");
    els.scannerStatus.textContent = "Camera scanning is not supported in this browser. Use the sample scan button below.";
    return;
  }

  try {
    scannerStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" }
      },
      audio: false
    });

    els.scannerVideo.srcObject = scannerStream;
    els.scannerVideo.classList.remove("hidden");
    els.scannerStatus.textContent = "Camera is live. Point it at a package QR code or barcode.";
    await els.scannerVideo.play();
    await setupBarcodeDetector();
    startDetectionLoop();
  } catch (error) {
    els.scannerVideo.classList.add("hidden");
    els.scannerStatus.textContent = cameraErrorMessage(error);
    els.scannerResult.textContent = "Detection unavailable in this session.";
    els.scannerResult.classList.remove("detected");
  }
}

function stopScanner() {
  if (scanFrameId) {
    cancelAnimationFrame(scanFrameId);
    scanFrameId = null;
  }

  if (scannerStream) {
    scannerStream.getTracks().forEach((track) => track.stop());
    scannerStream = null;
  }

  els.scannerVideo.pause();
  els.scannerVideo.srcObject = null;
  els.scannerVideo.classList.add("hidden");
}

function cameraErrorMessage(error) {
  if (window.location.protocol === "file:") {
    return "Open this site through a local server or hosted HTTPS URL to allow camera access, or use the sample scan button below.";
  }

  if (!window.isSecureContext) {
    return "Camera access requires a secure context. Use HTTPS or localhost, or use the sample scan button below.";
  }

  if (error && error.name === "NotAllowedError") {
    return "Camera permission was denied. Allow camera access in the browser and try again.";
  }

  if (error && error.name === "NotFoundError") {
    return "No camera was detected on this device. You can still use the sample scan action.";
  }

  return "Camera access could not be started here. Try localhost or use the sample scan button below.";
}

async function setupBarcodeDetector() {
  if (!("BarcodeDetector" in window)) {
    barcodeDetector = null;
    els.scannerStatus.textContent = "Camera is live, but barcode detection is not supported in this browser. Use Chrome or Edge on localhost, or use the sample scan button.";
    return;
  }

  const baseFormats = ["qr_code", "ean_13", "code_128", "upc_a", "upc_e"];
  const supportedFormats = typeof window.BarcodeDetector.getSupportedFormats === "function"
    ? await window.BarcodeDetector.getSupportedFormats()
    : baseFormats;
  const selectedFormats = baseFormats.filter((format) => supportedFormats.includes(format));

  barcodeDetector = new window.BarcodeDetector({
    formats: selectedFormats.length > 0 ? selectedFormats : undefined
  });
}

function startDetectionLoop() {
  if (!barcodeDetector) {
    return;
  }

  let detectionRunning = false;

  const tick = async () => {
    if (!scannerStream || els.scannerVideo.readyState < 2) {
      scanFrameId = requestAnimationFrame(tick);
      return;
    }

    if (detectionRunning) {
      scanFrameId = requestAnimationFrame(tick);
      return;
    }

    detectionRunning = true;

    try {
      const codes = await barcodeDetector.detect(els.scannerVideo);
      if (codes.length > 0) {
        await handleDetectedCode(codes[0].rawValue || "");
      }
    } catch (error) {
      els.scannerStatus.textContent = "Camera opened, but detection hit an error. Try a clearer QR code or use the sample scan button.";
    } finally {
      detectionRunning = false;
    }

    scanFrameId = requestAnimationFrame(tick);
  };

  scanFrameId = requestAnimationFrame(tick);
}

async function handleDetectedCode(rawValue) {
  const trimmedValue = rawValue.trim();
  if (!trimmedValue) {
    return;
  }

  const now = Date.now();
  if (trimmedValue === lastScannedValue && now - lastScanTimestamp < 3000) {
    return;
  }

  lastScannedValue = trimmedValue;
  lastScanTimestamp = now;
  els.scannerResult.textContent = `Detected: ${trimmedValue}`;
  els.scannerResult.classList.add("detected");

  if (packagedCatalog[trimmedValue]) {
    await addCatalogItem(trimmedValue);
    els.scannerStatus.textContent = `Detected ${trimmedValue} and added it to inventory.`;
    closeScannerModal();
    return;
  }

  els.scannerStatus.textContent = "Code detected. It is not mapped to a product yet, so it was not auto-added.";
}

async function addCatalogItem(code) {
  const entry = packagedCatalog[code];
  if (!entry) {
    return;
  }

  if (backendAvailable) {
    const state = await backendRequest("/api/scan", {
      method: "POST",
      body: JSON.stringify({ code })
    });

    if (state) {
      applyServerState(state);
      renderInventory();
      renderRecipes();
      updateDashboard();
      return;
    }
  }

  addItemLocally({
    name: entry.name,
    quantity: entry.quantity,
    unit: entry.unit,
    purchaseDate: todayString(),
    shelfLifeDays: entry.shelfLifeDays,
    storageLocation: entry.storageLocation,
    estimatedValue: entry.estimatedValue
  });

  renderInventory();
  renderRecipes();
  updateDashboard();
}
