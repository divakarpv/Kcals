import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { searchIndianFoods, indianFoodsDB } from '../src/data/indianFoods.js';
import { deduplicateFoods, rankAndFilterFoods } from '../src/data/foodSearchEngine.js';
import {
  addFoodEntry,
  clearAllAppData,
  computeRecipeNutrition,
  getCustomFoods,
  getCustomRecipes,
  getFoodLog,
  getScaledNutrition,
  saveCustomFood,
  saveCustomRecipe,
  saveMealTemplate,
  sumNutrition,
} from '../src/data/storage.js';
import { handleFoodCatalogRoutes } from '../server/foodCatalogRoutes.mjs';
import { closeAllDbs } from '../server/db.mjs';
import { resetRateLimitsForTests } from '../server/security.mjs';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
  };
}

function createCatalogTestServer(rootDir, mockFetch, seedFilePath = null) {
  return http.createServer(async (req, res) => {
    try {
      if (await handleFoodCatalogRoutes(req, res, rootDir, { fetchImpl: mockFetch, seedFilePath })) return;
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.statusCode = err.status || 500;
      res.end(JSON.stringify({ error: err.message || 'Server error' }));
    }
  });
}

test('Multilingual native scripts, diacritics, and transliterations match cleanly', () => {
  assert.equal(searchIndianFoods('김치')[0]?.id, 'fdc_2710077');
  assert.equal(searchIndianFoods('banh mi')[0]?.id, 'fdc_2709390');
  assert.equal(searchIndianFoods('phở')[0]?.id, 'fdc_2709873');
  assert.equal(searchIndianFoods('ラーメン')[0]?.id, 'fdc_2709871');
  assert.equal(searchIndianFoods('እንጀራ')[0]?.id, 'recipe_et_injera');
  assert.equal(searchIndianFoods('حمص')[0]?.id, 'fdc_174284');
  assert.equal(searchIndianFoods('നൂൽപുട്ട്')[0]?.id, 'kb007');
});

test('Country preference boosts local foods without hiding global results', () => {
  const inRice = searchIndianFoods('rice', { preferredCountry: 'IN', limit: 50 });
  assert.ok(inRice.length > 5);
  assert.equal(inRice[0].region === 'Kerala' || inRice[0].countries?.includes('IN'), true);
  // Global rice records remain accessible alongside boosted Indian rice foods
  assert.ok(inRice.some((f) => f.id === 'fdc_169757' || f.id === 'recipe_ng_jollof'));
  const globalWhileIn = searchIndianFoods('jollof', { preferredCountry: 'IN' });
  assert.equal(globalWhileIn[0]?.id, 'recipe_ng_jollof');

  const caResults = searchIndianFoods('poutine', { preferredCountry: 'CA' });
  assert.equal(caResults[0]?.id, 'cnf_6772');
});

test('Deduplication merges source duplicates while preserving raw/cooked, fried/steamed, and distinct brands', () => {
  const samplePool = [
    { id: 'off_kimchi', name: 'Kimchi', countries: ['KR'], source: 'openfoodfacts', calories: 18 },
    { id: 'fdc_kimchi', name: 'Kimchi', countries: ['KR'], source: 'usda_fndds', calories: 15 },
    { id: 'rice_raw', name: 'White Rice (raw)', preparation: 'raw', countries: ['GLOBAL'], source: 'usda_sr_legacy', calories: 365 },
    { id: 'rice_cooked', name: 'White Rice (cooked)', preparation: 'cooked', countries: ['GLOBAL'], source: 'usda_sr_legacy', calories: 130 },
    { id: 'dumpling_steamed', name: 'Gyoza (steamed)', preparation: 'cooked', countries: ['JP'], source: 'recipe_estimate', calories: 175 },
    { id: 'dumpling_fried', name: 'Gyoza (fried)', preparation: 'fried', countries: ['JP'], source: 'recipe_estimate', calories: 250 },
    { id: 'bar_a', name: 'Protein Bar', brand: 'Brand Alpha', countries: ['US'], source: 'usda_branded', calories: 200 },
    { id: 'bar_b', name: 'Protein Bar', brand: 'Brand Beta', countries: ['US'], source: 'usda_branded', calories: 240 },
  ];

  const deduped = rankAndFilterFoods(samplePool, 'kimchi', {});
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'fdc_kimchi');

  const allDeduped = deduplicateFoods(samplePool);
  assert.equal(allDeduped.length, 7);
  assert.ok(allDeduped.some((f) => f.id === 'rice_raw'));
  assert.ok(allDeduped.some((f) => f.id === 'rice_cooked'));
  assert.ok(allDeduped.some((f) => f.id === 'dumpling_steamed'));
  assert.ok(allDeduped.some((f) => f.id === 'dumpling_fried'));
  assert.ok(allDeduped.some((f) => f.id === 'bar_a'));
  assert.ok(allDeduped.some((f) => f.id === 'bar_b'));
});

test('Unit-based scaling, missing null nutrients, extended micronutrients, and immutable diary snapshots', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    // 1. Original unit scaling without fake gram weights
    const unitFood = {
      id: 'unit_item_1',
      name: 'Local Street Taco',
      calories: 180,
      protein: 9,
      carbs: 18,
      fat: 8,
      fiber: null,
      sugar: null,
      sodium: 320,
      unit: '1 taco',
      servingSize: 1,
      hasGramWeight: false,
      source: 'recipe_estimate',
      sourceLabel: 'Documented Recipe Estimate',
    };
    const scaledOneAndHalf = getScaledNutrition(unitFood, 1.5);
    assert.equal(scaledOneAndHalf.calories, 270);
    assert.equal(scaledOneAndHalf.sodium, 480);
    assert.equal(scaledOneAndHalf.fiber, null);
    assert.equal(scaledOneAndHalf.sugar, null);

    // 2. Extended nutrient scaling & diary snapshot immutability
    const poutine = searchIndianFoods('poutine')[0];
    const scaledPoutine = getScaledNutrition(poutine, 200);
    assert.equal(scaledPoutine.sugar, null);
    assert.equal(scaledPoutine.sodium, 1228);
    assert.ok(scaledPoutine.minerals?.calcium_mg > 300);

    const catalogItem = JSON.parse(JSON.stringify(indianFoodsDB.find((f) => f.id === 'kb005')));
    const { entry } = addFoodEntry({ ...catalogItem, quantity: 140, portionLabel: '2 appams (140g)', mealType: 'breakfast' }, '2026-12-09');
    // Mutate catalog copy after logging
    catalogItem.calories = 999;
    catalogItem.sourceLabel = 'Mutated Label';

    const stored = getFoodLog().find((e) => e.id === entry.id);
    assert.equal(stored.nutritionSnapshot.calories, 142);
    assert.equal(getScaledNutrition(stored).calories, 284);
    assert.equal(stored.nutritionSnapshot.sourceLabel, 'IFCT 2017 / NIN Hyderabad');

    const totals = sumNutrition([stored]);
    assert.equal(Math.round(totals.calories), 284);

    // 3. Existing Kerala Saved Meals compatibility
    const meals = saveMealTemplate({
      name: 'Kerala Breakfast',
      defaultMealType: 'breakfast',
      items: [stored],
    });
    assert.equal(meals[0].items[0].foodId, 'kb005');
  } finally {
    clearAllAppData();
    globalThis.localStorage = prevStorage;
  }
});

test('Offline private custom foods and recipe builder calculate per-serving totals and preserve nulls', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const rice = searchIndianFoods('Rice, white, long-grain, regular, cooked')[0];
    const oil = searchIndianFoods('olive oil')[0];
    assert.ok(rice && oil);

    const calc = computeRecipeNutrition([
      { ...rice, quantity: 300, portionLabel: '300g' },
      { ...oil, quantity: 10, portionLabel: '10g' },
    ], 2, 310);

    // 300g rice (390 kcal) + 10g oil (88.4 kcal) = 478.4 / 2 = 239 kcal
    assert.equal(calc.calories, 239);
    assert.equal(calc.hasGramWeight, true);
    assert.equal(calc.servingSize, 155);
    assert.match(calc.calculationNote, /cooked yield 310g/);

    const savedRecipe = saveCustomRecipe({
      name: 'My Garlic Rice',
      ingredients: [
        { ...rice, quantity: 300, portionLabel: '300g' },
        { ...oil, quantity: 10, portionLabel: '10g' },
      ],
      servings: 2,
      cookedYieldG: 310,
    });
    assert.equal(savedRecipe.isPrivate, true);
    assert.equal(getCustomRecipes().length, 1);

    saveCustomFood({
      name: 'Label Oat Drink',
      calories: 120,
      protein: 2.5,
      carbs: 16,
      fat: 5,
      fiber: null,
      sugar: 7,
      sodium: 95,
      servingSize: 250,
      unit: '250ml',
      hasGramWeight: true,
    });
    assert.equal(getCustomFoods().length, 1);

    const foundPrivate = searchIndianFoods('Label Oat Drink', { customFoods: getCustomFoods() });
    assert.equal(foundPrivate[0]?.source, 'user_food');
    assert.equal(foundPrivate[0]?.sugar, 7);
  } finally {
    clearAllAppData();
    globalThis.localStorage = prevStorage;
  }
});

test('Server catalog API handles provider outages gracefully, prefers official labels, and enforces suggestion review', async (t) => {
  resetRateLimitsForTests();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kcals-catalog-'));
  fs.writeFileSync(
    path.join(tempRoot, '.env.local'),
    'ADMIN_REVIEW_KEY=test-admin-secret\nUSDA_FDC_API_KEY=secret-usda-key-never-leak\n',
    'utf8'
  );

  // Mock fetch simulating:
  // 1) Timeout/503 outage for search queries (to verify SQLite fallback)
  // 2) Dual barcode hit (USDA Branded vs OFF) preferring official USDA Branded label
  const mockFetch = async (url) => {
    if (url.includes('/foods/search') && url.includes('8901234567890')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          foods: [{
            fdcId: 999001,
            description: 'Official Label Coconut Milk',
            dataType: 'Branded',
            brandOwner: 'Official Mills',
            gtinUpc: '8901234567890',
            servingSize: 240,
            servingSizeUnit: 'ml',
            foodNutrients: [
              { nutrientNumber: '208', value: 180 },
              { nutrientNumber: '203', value: 2.0 },
              { nutrientNumber: '205', value: 6.0 },
              { nutrientNumber: '204', value: 17.0 },
              { nutrientNumber: '269', value: 3.0 },
              { nutrientNumber: '307', value: 25 },
            ],
          }],
        }),
      };
    }
    if (url.includes('openfoodfacts.org/api/v2/product/8901234567890')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            code: '8901234567890',
            product_name: 'Community Coconut Milk',
            nutriments: { 'energy-kcal_100g': 175 },
          },
        }),
      };
    }
    throw new Error('Simulated provider network outage');
  };

  const seedPath = path.resolve(process.cwd(), 'server', 'data', 'globalCatalogBatches.json');
  const server = createCatalogTestServer(tempRoot, mockFetch, seedPath);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // 1. Coverage stats reflect seeded SQLite records accurately
  const statsRes = await fetch(`${baseUrl}/api/foods/catalog-stats`);
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.ok(stats.totalRecords > 500);

  // 2. Search still succeeds during external provider outage & never leaks USDA_FDC_API_KEY
  const searchRes = await fetch(`${baseUrl}/api/foods/search?q=jollof&country=NG`);
  assert.equal(searchRes.status, 200);
  const searchBodyText = await searchRes.text();
  assert.equal(searchBodyText.includes('secret-usda-key-never-leak'), false);
  const searchData = JSON.parse(searchBodyText);
  assert.equal(searchData.degraded, true);
  assert.ok(searchData.providerWarnings.length >= 1);
  assert.equal(searchData.items[0]?.id, 'recipe_ng_jollof');

  // 3. Barcode prefers official USDA Branded nutrition label over OFF community record
  const barRes = await fetch(`${baseUrl}/api/foods/barcode/8901234567890`);
  assert.equal(barRes.status, 200);
  const barData = await barRes.json();
  assert.equal(barData.product?.source, 'usda_branded');
  assert.equal(barData.product?.sugar, 3);
  assert.equal(barData.product?.sodium, 25);

  // 4. Suggest-a-food stays pending/private until approved by admin
  const sugRes = await fetch(`${baseUrl}/api/foods/suggest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Unreviewed Test Mandazi',
      countryCode: 'KE',
      servingQty: 100,
      servingUnit: '100g',
      calories: 310,
      protein: 5.5,
      sugar: 9.2,
    }),
  });
  assert.equal(sugRes.status, 201);
  const sugJson = await sugRes.json();
  assert.equal(sugJson.suggestion.status, 'pending');

  // Must NOT appear in public search while pending
  const beforeApprove = await fetch(`${baseUrl}/api/foods/search?q=Mandazi&online=0`).then((r) => r.json());
  assert.equal(beforeApprove.items.length, 0);

  // Admin approves
  const approveRes = await fetch(`${baseUrl}/api/admin/food-suggestions/${sugJson.suggestion.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Key': 'test-admin-secret',
    },
    body: JSON.stringify({ status: 'approved', reviewerNote: 'Verified recipe entry' }),
  });
  assert.equal(approveRes.status, 200);

  // Now appears in public catalog search with Verified source
  const afterApprove = await fetch(`${baseUrl}/api/foods/search?q=Mandazi&online=0`).then((r) => r.json());
  assert.equal(afterApprove.items.length, 1);
  assert.equal(afterApprove.items[0].source, 'community_approved');
  assert.equal(afterApprove.items[0].sugar, 9.2);
});
