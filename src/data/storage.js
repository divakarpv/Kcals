// Account-aware local + server-synced persistence layer.
// Preserves full backward compatibility with existing ct_* localStorage keys for local/guest diaries.
const KEYS = {
  LOG: 'ct_food_log',
  COMPLETE_DAYS: 'ct_complete_days',
  WEIGHT: 'ct_weight_log',
  GOALS: 'ct_goals',
  GOAL_HISTORY: 'ct_goal_history',
  PROFILE: 'ct_profile',
  MEAL_PLAN: 'ct_meal_plan',
  STEPS: 'ct_steps_log',
  FAVORITES: 'ct_favorites',
  SAVED_MEALS: 'ct_saved_meals',
  REPORTS: 'ct_food_reports',
  AI_PROXY_URL: 'ct_ai_proxy_url',
  ONBOARDING: 'ct_onboarding_seen',
};

const KEY_TO_ACCOUNT_FIELD = {
  [KEYS.LOG]: 'foodLog',
  [KEYS.COMPLETE_DAYS]: 'completeDaysMap',
  [KEYS.WEIGHT]: 'weightLog',
  [KEYS.GOALS]: 'goals',
  [KEYS.GOAL_HISTORY]: 'goalHistory',
  [KEYS.PROFILE]: 'profile',
  [KEYS.MEAL_PLAN]: 'mealPlan',
  [KEYS.STEPS]: 'stepsLog',
  [KEYS.FAVORITES]: 'favorites',
  [KEYS.SAVED_MEALS]: 'savedMeals',
  [KEYS.REPORTS]: 'foodReports',
};

try {
  localStorage.removeItem('ct_gemini_key');
} catch {
  // Ignore storage restrictions
}

// ─── Active Account Scope & Per-UID Offline Sync Cache ────────────────
const ACCOUNT_CACHE_PREFIX = 'ct_account_cache_';
const ACCOUNT_SYNC_META_PREFIX = 'ct_account_sync_';
let activeAccount = null; // { uid, revision, data, deletedIds, onSync }

export function getOfflineAccountCache(uid) {
  if (!uid) return null;
  return readLocalRaw(`${ACCOUNT_CACHE_PREFIX}${uid}`, null);
}

export function saveOfflineAccountCache(uid, cachePayload) {
  if (!uid) return;
  try {
    localStorage.setItem(`${ACCOUNT_CACHE_PREFIX}${uid}`, JSON.stringify(cachePayload));
  } catch {
    // Ignore storage quota errors
  }
}

export function getOfflineSyncMeta(uid) {
  if (!uid) return null;
  return readLocalRaw(`${ACCOUNT_SYNC_META_PREFIX}${uid}`, null);
}

export function saveOfflineSyncMeta(uid, meta) {
  if (!uid) return;
  try {
    if (meta) {
      localStorage.setItem(`${ACCOUNT_SYNC_META_PREFIX}${uid}`, JSON.stringify(meta));
    } else {
      localStorage.removeItem(`${ACCOUNT_SYNC_META_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearOfflineAccountDeviceData(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(`${ACCOUNT_CACHE_PREFIX}${uid}`);
    localStorage.removeItem(`${ACCOUNT_SYNC_META_PREFIX}${uid}`);
    localStorage.removeItem(`ct_import_handled_${uid}`);
  } catch {
    // Ignore storage restrictions
  }
}

export function getActiveAccountUid() {
  return activeAccount?.uid || null;
}

export function setActiveAccountScope(uid, accountData, onSync, { revision = 1, deletedIds = null } = {}) {
  const clonedData = JSON.parse(JSON.stringify(accountData || {}));
  activeAccount = {
    uid,
    revision: Number(revision) || 1,
    data: clonedData,
    deletedIds: deletedIds ? JSON.parse(JSON.stringify(deletedIds)) : {},
    onSync: typeof onSync === 'function' ? onSync : null,
  };
  saveOfflineAccountCache(uid, {
    uid,
    revision: activeAccount.revision,
    data: clonedData,
    cachedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ck-data-change', { detail: { uid } }));
  }
}

export function clearActiveAccountScope({ purgeOfflineCacheForUid = null } = {}) {
  const prevUid = purgeOfflineCacheForUid || activeAccount?.uid || null;
  if (purgeOfflineCacheForUid && prevUid) {
    clearOfflineAccountDeviceData(prevUid);
  }
  activeAccount = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ck-data-change', { detail: { uid: null } }));
  }
}

function recordAccountDeletionTombstone(collection, itemId) {
  if (!activeAccount || itemId === undefined || itemId === null) return;
  if (!activeAccount.deletedIds[collection]) activeAccount.deletedIds[collection] = [];
  const strId = String(itemId);
  if (!activeAccount.deletedIds[collection].includes(strId)) {
    activeAccount.deletedIds[collection].push(strId);
  }
}

function readLocalRaw(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeRead(key, fallback) {
  if (activeAccount) {
    const field = KEY_TO_ACCOUNT_FIELD[key];
    if (field) {
      const val = activeAccount.data?.[field];
      return val !== undefined && val !== null ? val : fallback;
    }
  }
  return readLocalRaw(key, fallback);
}

function safeWrite(key, value) {
  if (activeAccount) {
    const field = KEY_TO_ACCOUNT_FIELD[key];
    if (field) {
      activeAccount.data[field] = value;
      saveOfflineAccountCache(activeAccount.uid, {
        uid: activeAccount.uid,
        revision: activeAccount.revision,
        data: activeAccount.data,
        cachedAt: new Date().toISOString(),
      });
      activeAccount.onSync?.(activeAccount.data, activeAccount.deletedIds);
      return;
    }
  }
  localStorage.setItem(key, JSON.stringify(value));
}

export function toLocalDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayStr() {
  return toLocalDateStr(new Date());
}

export function getEntryDate(entry) {
  if (!entry) return getTodayStr();
  if (entry.date) return entry.date;
  if (entry.timestamp) {
    const parsed = new Date(entry.timestamp);
    if (!Number.isNaN(parsed.getTime())) return toLocalDateStr(parsed);
    return entry.timestamp.slice(0, 10);
  }
  return getTodayStr();
}

export function getGoals() {
  const defaults = {
    calories: 2000,
    protein: 150,
    carbs: 250,
    fat: 65,
    fiber: 30,
    steps: 8000,
    includeStepCalories: false,
    goalType: 'maintenance',
    adaptiveEnabled: false,
    estimatedMaintenance: null,
    lockedMacros: {},
    lastCheckInDate: null,
    acceptedCheckInDates: [],
  };
  const saved = safeRead(KEYS.GOALS, null);
  return saved ? { ...defaults, ...saved } : defaults;
}

export function saveGoals(g) {
  safeWrite(KEYS.GOALS, g);
}

export function getGoalHistory() {
  return safeRead(KEYS.GOAL_HISTORY, []);
}

export function recordGoalChange(entry) {
  const history = [...getGoalHistory()];
  history.unshift({
    id: `gh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    recordedAt: new Date().toISOString(),
    effectiveDate: entry.effectiveDate || getTodayStr(),
    ...entry,
  });
  const trimmed = history.slice(0, 50);
  safeWrite(KEYS.GOAL_HISTORY, trimmed);
  return trimmed;
}

export function getOnboardingSeen() {
  try {
    return localStorage.getItem(KEYS.ONBOARDING) === '1';
  } catch {
    return false;
  }
}

export function setOnboardingSeen(val = true) {
  try {
    if (val) localStorage.setItem(KEYS.ONBOARDING, '1');
    else localStorage.removeItem(KEYS.ONBOARDING);
  } catch {
    // Ignore storage restrictions
  }
}

export function hasExistingUserData() {
  return Boolean(
    localStorage.getItem(KEYS.LOG) ||
    localStorage.getItem(KEYS.GOALS) ||
    localStorage.getItem(KEYS.WEIGHT) ||
    localStorage.getItem(KEYS.SAVED_MEALS)
  );
}

export function getProfile() {
  const defaults = {
    name: '',
    age: 25,
    weight: 70,
    height: 170,
    gender: 'male',
    activityLevel: 'moderate',
  };
  const saved = safeRead(KEYS.PROFILE, null);
  return saved ? { ...defaults, ...saved } : defaults;
}

export function saveProfile(p) {
  safeWrite(KEYS.PROFILE, p);
}

export function getAiProxyUrl() {
  try {
    return localStorage.getItem(KEYS.AI_PROXY_URL) || '';
  } catch {
    return '';
  }
}

export function saveAiProxyUrl(url) {
  const cleaned = (url || '').trim();
  if (cleaned) localStorage.setItem(KEYS.AI_PROXY_URL, cleaned);
  else localStorage.removeItem(KEYS.AI_PROXY_URL);
}

// ─── Complete Day Flags (for Adaptive Estimator) ─────────────────────
export function getCompleteDaysMap() {
  return safeRead(KEYS.COMPLETE_DAYS, {});
}

export function isDayComplete(dateStr) {
  return getCompleteDaysMap()[dateStr] === true;
}

export function setDayComplete(dateStr, complete) {
  const map = { ...getCompleteDaysMap() };
  if (complete) {
    map[dateStr] = true;
    if (activeAccount?.deletedIds?.completeDaysMap) {
      activeAccount.deletedIds.completeDaysMap = activeAccount.deletedIds.completeDaysMap.filter((d) => d !== dateStr);
    }
  } else {
    delete map[dateStr];
    recordAccountDeletionTombstone('completeDaysMap', dateStr);
  }
  safeWrite(KEYS.COMPLETE_DAYS, map);
  return map;
}

// ─── Food Log ────────────────────────────────────────────────────────
export function getFoodLog() {
  return safeRead(KEYS.LOG, []);
}

export function saveFoodLog(log) {
  safeWrite(KEYS.LOG, log);
}

let lastEntryCounter = 0;
function makeEntryId() {
  lastEntryCounter = (lastEntryCounter + 1) % 1000;
  return `${Date.now()}_${lastEntryCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function addFoodEntry(entry, targetDate = null) {
  const log = [...getFoodLog()];
  const date = targetDate || entry.date || getTodayStr();
  const created = {
    ...entry,
    foodId: entry.foodId || entry.id || null,
    id: makeEntryId(),
    date,
    timestamp: entry.timestamp || new Date().toISOString(),
  };
  log.push(created);
  saveFoodLog(log);
  return { log, entry: created };
}

export function updateFoodEntry(id, updates) {
  const updatedAt = new Date().toISOString();
  const log = getFoodLog().map((e) => (e.id === id ? { ...e, ...updates, updatedAt } : e));
  saveFoodLog(log);
  return log;
}

export function removeFoodEntry(id) {
  recordAccountDeletionTombstone('foodLog', id);
  const log = getFoodLog().filter((e) => e.id !== id);
  saveFoodLog(log);
  return log;
}

export function restoreFoodEntry(entry) {
  if (!entry) return getFoodLog();
  const log = [...getFoodLog()];
  if (!log.some((e) => e.id === entry.id)) {
    log.push(entry);
    saveFoodLog(log);
  }
  return log;
}

export function getEntriesForDate(dateStr) {
  return getFoodLog().filter((e) => getEntryDate(e) === dateStr);
}

export function getRecentFoods(limit = 10) {
  const log = [...getFoodLog()].reverse();
  const seen = new Set();
  const recent = [];
  for (const entry of log) {
    const key = String(entry.foodId || entry.name || '').toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    recent.push(entry);
    if (recent.length >= limit) break;
  }
  return recent;
}

// ─── Favorites ───────────────────────────────────────────────────────
export function getFavorites() {
  return safeRead(KEYS.FAVORITES, []);
}

export function isFavoriteFood(foodIdOrName) {
  const key = String(foodIdOrName || '').toLowerCase();
  return getFavorites().some((f) => String(f.id || f.name || '').toLowerCase() === key);
}

export function toggleFavoriteFood(food) {
  const favs = getFavorites();
  const key = String(food.foodId || food.id || food.name || '').toLowerCase();
  const exists = favs.some((f) => String(f.id || f.name || '').toLowerCase() === key);
  const next = exists
    ? favs.filter((f) => String(f.id || f.name || '').toLowerCase() !== key)
    : [{ ...food, id: food.foodId || food.id || `fav_${Date.now()}` }, ...favs].slice(0, 40);
  safeWrite(KEYS.FAVORITES, next);
  return { favorites: next, added: !exists };
}

// ─── Saved Repeat Meals ──────────────────────────────────────────────
export function getSavedMeals() {
  return safeRead(KEYS.SAVED_MEALS, []);
}

export function saveMealTemplate({ id, name, defaultMealType = 'breakfast', items = [] }) {
  const meals = getSavedMeals();
  const cleanName = (name || '').trim() || 'Saved Meal';
  const normalizedItems = items.map((item) => ({
    foodId: item.foodId || item.id || null,
    name: item.name,
    calories: item.calories ?? null,
    protein: item.protein ?? null,
    carbs: item.carbs ?? null,
    fat: item.fat ?? null,
    fiber: item.fiber ?? null,
    unit: item.unit || '100g',
    servingSize: item.servingSize || 100,
    quantity: item.quantity || item.servingSize || 100,
    portionLabel: item.portionLabel || null,
    portions: item.portions || null,
    category: item.category || 'Meal',
    region: item.region || 'Kerala',
    sourceLabel: item.sourceLabel || null,
    isEstimate: Boolean(item.isEstimate),
  }));

  let next;
  if (id && meals.some((m) => m.id === id)) {
    next = meals.map((m) =>
      m.id === id ? { ...m, name: cleanName, defaultMealType, items: normalizedItems, updatedAt: new Date().toISOString() } : m
    );
  } else {
    const newMeal = {
      id: `meal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      defaultMealType,
      items: normalizedItems,
      createdAt: new Date().toISOString(),
    };
    next = [newMeal, ...meals];
  }
  safeWrite(KEYS.SAVED_MEALS, next);
  return next;
}

export function deleteSavedMeal(id) {
  recordAccountDeletionTombstone('savedMeals', id);
  const next = getSavedMeals().filter((m) => m.id !== id);
  safeWrite(KEYS.SAVED_MEALS, next);
  return next;
}

// ─── Food Reports ────────────────────────────────────────────────────
export function getFoodReports() {
  return safeRead(KEYS.REPORTS, []);
}

export function addFoodReport(report) {
  const reports = getFoodReports();
  const entry = {
    id: `rep_${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...report,
  };
  const next = [entry, ...reports];
  safeWrite(KEYS.REPORTS, next);
  return next;
}

// ─── Weight Log ──────────────────────────────────────────────────────
export function getWeightLog() {
  return safeRead(KEYS.WEIGHT, []);
}

export function addWeightEntry(weight, note = '', dateOverride = null) {
  const log = [...getWeightLog()];
  const entry = { id: Date.now() + Math.floor(Math.random() * 1000), weight, note, date: dateOverride || getTodayStr() };
  log.push(entry);
  safeWrite(KEYS.WEIGHT, log);
  return log;
}

export function removeWeightEntry(id) {
  recordAccountDeletionTombstone('weightLog', id);
  const log = getWeightLog().filter((e) => e.id !== id);
  safeWrite(KEYS.WEIGHT, log);
  return log;
}

// ─── Meal Plan ───────────────────────────────────────────────────────
export function getMealPlan() {
  return safeRead(KEYS.MEAL_PLAN, {});
}

export function saveMealPlan(plan) {
  safeWrite(KEYS.MEAL_PLAN, plan);
}

export function setMealPlanItem(weekKey, dayKey, mealType, item) {
  const plan = JSON.parse(JSON.stringify(getMealPlan()));
  if (!plan[weekKey]) plan[weekKey] = {};
  if (!plan[weekKey][dayKey]) plan[weekKey][dayKey] = {};
  if (!plan[weekKey][dayKey][mealType]) plan[weekKey][dayKey][mealType] = [];
  plan[weekKey][dayKey][mealType].push(item);
  saveMealPlan(plan);
  return plan;
}

export function removeMealPlanItem(weekKey, dayKey, mealType, itemId) {
  recordAccountDeletionTombstone('mealPlan', itemId);
  const plan = JSON.parse(JSON.stringify(getMealPlan()));
  if (plan[weekKey]?.[dayKey]?.[mealType]) {
    plan[weekKey][dayKey][mealType] = plan[weekKey][dayKey][mealType].filter((i) => i.id !== itemId);
    saveMealPlan(plan);
  }
  return plan;
}

// ─── Nutrition Math (Preserves null/unknown values) ──────────────────
export function getMacroBase(entry) {
  if (!entry) return 100;
  if (entry.unit === '100g' || entry.unit === '100ml') return 100;
  return entry.servingSize || 100;
}

export function scaleNutrient(value, factor) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Number(value) * factor;
}

export function getScaledNutrition(entry, quantityOverride = null) {
  const qty = quantityOverride ?? entry?.quantity ?? entry?.servingSize ?? 100;
  const factor = qty / getMacroBase(entry);
  const cal = scaleNutrient(entry?.calories, factor);
  const p = scaleNutrient(entry?.protein, factor);
  const c = scaleNutrient(entry?.carbs, factor);
  const f = scaleNutrient(entry?.fat, factor);
  const fib = scaleNutrient(entry?.fiber, factor);
  return {
    calories: cal === null ? null : Math.round(cal),
    protein: p === null ? null : Math.round(p * 10) / 10,
    carbs: c === null ? null : Math.round(c * 10) / 10,
    fat: f === null ? null : Math.round(f * 10) / 10,
    fiber: fib === null ? null : Math.round(fib * 10) / 10,
  };
}

export function sumNutrition(entries) {
  return entries.reduce(
    (acc, e) => {
      const factor = (e.quantity ?? e.servingSize ?? 100) / getMacroBase(e);
      if (e.calories !== null && e.calories !== undefined) acc.calories += Number(e.calories) * factor;
      else acc.hasUnknownCalories = true;

      if (e.protein !== null && e.protein !== undefined) acc.protein += Number(e.protein) * factor;
      else acc.hasUnknownMacros = true;

      if (e.carbs !== null && e.carbs !== undefined) acc.carbs += Number(e.carbs) * factor;
      else acc.hasUnknownMacros = true;

      if (e.fat !== null && e.fat !== undefined) acc.fat += Number(e.fat) * factor;
      else acc.hasUnknownMacros = true;

      if (e.fiber !== null && e.fiber !== undefined) acc.fiber += Number(e.fiber) * factor;
      else acc.hasUnknownMacros = true;

      return acc;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, hasUnknownCalories: false, hasUnknownMacros: false }
  );
}

export function calculateTDEE(profile) {
  const { age, weight, height, gender, activityLevel } = profile;
  const bmr =
    gender === 'male'
      ? 10 * weight + 6.25 * height - 5 * age + 5
      : 10 * weight + 6.25 * height - 5 * age - 161;
  const multipliers = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 };
  return Math.round(bmr * (multipliers[activityLevel] || 1.55));
}

// ─── Steps Log ───────────────────────────────────────────────────────
export function getStepsLog() {
  return safeRead(KEYS.STEPS, {});
}

export function saveStepsForDate(dateStr, steps, source = 'sensor') {
  const log = { ...getStepsLog() };
  log[dateStr] = {
    steps: Math.max(0, Math.round(steps || 0)),
    source,
    updatedAt: new Date().toISOString(),
  };
  safeWrite(KEYS.STEPS, log);
  return log;
}

export function getStepsForDate(dateStr = getTodayStr()) {
  const log = getStepsLog();
  return log[dateStr]?.steps || 0;
}

export function estimateStepCalories(steps, weightKg = 70) {
  return Math.round((steps || 0) * 0.04 * ((weightKg || 70) / 70));
}

export function estimateStepDistanceKm(steps, heightCm = 170) {
  const strideM = ((heightCm || 170) / 100) * 0.414;
  return (((steps || 0) * strideM) / 1000).toFixed(2);
}

// ─── Guest Local Diary Preview & Import Helpers ──────────────────────
export function getGuestLocalImportPayload() {
  const foodLog = readLocalRaw(KEYS.LOG, []);
  const completeDaysMap = readLocalRaw(KEYS.COMPLETE_DAYS, {});
  const weightLog = readLocalRaw(KEYS.WEIGHT, []);
  const savedMeals = readLocalRaw(KEYS.SAVED_MEALS, []);
  const favorites = readLocalRaw(KEYS.FAVORITES, []);
  const mealPlan = readLocalRaw(KEYS.MEAL_PLAN, {});
  const stepsLog = readLocalRaw(KEYS.STEPS, {});
  const goals = readLocalRaw(KEYS.GOALS, null);
  const goalHistory = readLocalRaw(KEYS.GOAL_HISTORY, []);
  const profile = readLocalRaw(KEYS.PROFILE, null);
  return {
    foodLog,
    completeDaysMap,
    weightLog,
    savedMeals,
    favorites,
    mealPlan,
    stepsLog,
    goals,
    goalHistory,
    profile,
  };
}

export function getGuestLocalImportPreview() {
  const p = getGuestLocalImportPayload();
  const planCount = Object.values(p.mealPlan || {}).reduce(
    (sum, days) => sum + Object.values(days || {}).reduce(
      (s2, meals) => s2 + Object.values(meals || {}).reduce((s3, arr) => s3 + (arr?.length || 0), 0),
      0
    ),
    0
  );
  const hasAny =
    p.foodLog.length > 0 ||
    p.weightLog.length > 0 ||
    p.savedMeals.length > 0 ||
    p.favorites.length > 0 ||
    planCount > 0 ||
    Boolean(p.goals);

  return {
    hasAny,
    foodCount: p.foodLog.length,
    weightCount: p.weightLog.length,
    savedMealCount: p.savedMeals.length,
    favoriteCount: p.favorites.length,
    mealPlanCount: planCount,
    hasGoals: Boolean(p.goals),
  };
}

// ─── Data Export & Deletion ──────────────────────────────────────────
export function exportAllData() {
  return {
    app: 'CalorieKerala',
    accountUid: getActiveAccountUid(),
    exportedAt: new Date().toISOString(),
    storageType: getActiveAccountUid() ? 'account-synced' : 'browser-localStorage',
    data: {
      foodLog: getFoodLog(),
      completeDaysMap: getCompleteDaysMap(),
      savedMeals: getSavedMeals(),
      favorites: getFavorites(),
      weightLog: getWeightLog(),
      mealPlan: getMealPlan(),
      stepsLog: getStepsLog(),
      goals: getGoals(),
      goalHistory: getGoalHistory(),
      profile: getProfile(),
      foodReports: getFoodReports(),
    },
  };
}

function csvCell(val) {
  const s = val === null || val === undefined ? 'Unknown' : String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

export function exportDiaryCSV() {
  const headers = ['Date', 'Meal', 'Name', 'Portion', 'Quantity(g/ml)', 'Calories(kcal)', 'Protein(g)', 'Carbs(g)', 'Fat(g)', 'Fiber(g)', 'Source', 'Estimate'];
  const rows = getFoodLog().map((entry) => {
    const scaled = getScaledNutrition(entry);
    return [
      getEntryDate(entry),
      entry.mealType || 'snacks',
      entry.name,
      entry.portionLabel || `${entry.quantity || entry.servingSize || 100}g`,
      entry.quantity || entry.servingSize || 100,
      scaled.calories,
      scaled.protein,
      scaled.carbs,
      scaled.fat,
      scaled.fiber,
      entry.sourceLabel || entry.source || 'Local',
      entry.isEstimate ? 'Yes' : 'No',
    ]
      .map(csvCell)
      .join(',');
  });
  return [headers.map(csvCell).join(','), ...rows].join('\n');
}

export function clearDiaryData() {
  saveFoodLog([]);
  safeWrite(KEYS.COMPLETE_DAYS, {});
}

export function clearAllAppData() {
  if (activeAccount) {
    activeAccount.data = {
      foodLog: [],
      completeDaysMap: {},
      weightLog: [],
      mealPlan: {},
      savedMeals: [],
      favorites: [],
      stepsLog: {},
      goals: getGoals(),
      goalHistory: [],
      profile: getProfile(),
      foodReports: [],
    };
    activeAccount.onSync?.(activeAccount.data);
    return;
  }
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
}
