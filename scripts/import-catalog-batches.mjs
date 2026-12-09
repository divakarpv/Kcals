/**
 * Batch importer for Kcals server-side global food catalog.
 *
 * Pulls live verified nutrition records from:
 *  1. USDA FoodData Central (CC0 1.0 Public Domain) - Foundation, SR Legacy, Survey (FNDDS), Branded
 *  2. Health Canada Canadian Nutrient File (OGL - Canada)
 *  3. Open Food Facts v2 (ODbL / DbCL v1.0) - regional packaged products & drinks
 * Plus merges documented recipe estimates for regional dishes lacking database coverage.
 *
 * Output is written strictly to server/data/ (never inside src/) so the full dataset
 * stays out of the frontend Vite bundle.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeCnfFood, normalizeFdcFood, normalizeOffProduct } from '../server/foodProviders.mjs';
import { deduplicateFoods, getFoodCountries } from '../src/data/foodSearchEngine.js';
import { ALL_COUNTRIES, getCountryMeta } from '../src/data/countries.js';
import { readEnvValue, getSupportEmail } from '../server/security.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'server', 'data', 'globalCatalogBatches.json');
const STATS_PATH = path.join(ROOT_DIR, 'server', 'data', 'catalogCoverageSummary.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FDC_BATCH_QUERIES = [
  { query: 'rice oat wheat quinoa bread pasta potato', dataType: 'Foundation,SR Legacy', pageSize: 150 },
  { query: 'chicken beef pork salmon shrimp egg tofu lentils', dataType: 'Foundation,SR Legacy', pageSize: 150 },
  { query: 'milk yogurt cheese butter olive oil banana apple', dataType: 'Foundation,SR Legacy', pageSize: 150 },
  { query: 'tacos OR burrito OR ramen OR pho OR sushi OR curry OR biryani OR falafel OR hummus', dataType: 'Survey (FNDDS)', pageSize: 150 },
  { query: 'pizza OR burger OR pasta OR soup OR salad OR sandwich OR pancake', dataType: 'Survey (FNDDS)', pageSize: 150 },
  { query: 'kimchi pad thai fried rice gyro shawarma empanada paella', dataType: 'Survey (FNDDS)', pageSize: 100 },
  { query: 'oatmeal yogurt cereal protein bar crackers juice soda', dataType: 'Branded', pageSize: 100 },
];

const CNF_TARGETS = [
  /^poutine$/i,
  /^syrups?,\s*maple/i,
  /bannock/i,
  /tourti[eè]re/i,
  /^fish,\s*salmon,\s*atlantic,\s*wild/i,
  /^wild rice,\s*cooked/i,
  /^blueberries,\s*wild/i,
  /^cereals?,\s*oats,\s*regular.*cooked/i,
];

const OFF_COUNTRY_BATCHES = [
  'IN', 'GB', 'FR', 'DE', 'IT', 'ES', 'JP', 'KR', 'CN', 'TH',
  'ID', 'VN', 'PH', 'MY', 'SG', 'AE', 'SA', 'TR', 'EG', 'MA',
  'NG', 'KE', 'ZA', 'BR', 'MX', 'AR', 'CO', 'AU', 'NZ', 'CA',
  'PL', 'NL', 'CH', 'SE', 'GR', 'PT', 'PK', 'BD', 'LK', 'NP',
];

// Documented recipe estimates derived from measured IFCT / USDA base ingredients & cooked yield
export const DOCUMENTED_REGIONAL_RECIPES = [
  {
    id: 'recipe_ng_jollof',
    name: 'Nigerian Jollof Rice',
    nativeNames: ['Jollof', 'Benachin', 'Party Jollof'],
    aliases: ['west african jollof', 'benachin', 'jollof rice'],
    category: 'Home-Cooked Dish',
    region: 'Sub-Saharan Africa',
    countries: ['NG', 'GH', 'SN', 'GM', 'SL'],
    preparation: 'cooked',
    calories: 168,
    protein: 3.3,
    carbs: 28.4,
    fat: 4.6,
    fiber: 1.5,
    sugar: 2.1,
    sodium: 340,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 250,
    hasGramWeight: true,
    portions: [{ label: '1 cup (180g)', g: 180, documented: true }, { label: '1 plate (250g)', g: 250, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:ng_jollof_rice',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~920g): 300g long-grain rice (1095 kcal) + 200g fresh tomato/pepper puree (44 kcal) + 35g vegetable oil (309 kcal) + 80g onion (32 kcal) + 50g tomato paste (41 kcal) + 4g salt.',
  },
  {
    id: 'recipe_et_injera',
    name: 'Injera (Fermented Teff Flatbread)',
    nativeNames: ['እንጀራ'],
    aliases: ['injera', 'enjera', 'teff flatbread'],
    category: 'Staple',
    region: 'Sub-Saharan Africa',
    countries: ['ET', 'ER'],
    preparation: 'cooked',
    calories: 158,
    protein: 4.8,
    carbs: 31.2,
    fat: 1.2,
    fiber: 3.4,
    sugar: null,
    sodium: 15,
    vitamins: null,
    minerals: { iron_mg: 3.1, calcium_mg: 74 },
    unit: '100g',
    servingSize: 120,
    hasGramWeight: true,
    portions: [{ label: '1 flatbread (~120g)', g: 120, documented: true }, { label: '2 pieces (240g)', g: 240, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:et_injera',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~580g): 250g whole-grain teff flour USDA #20142 (918 kcal, 33.3g P, 182.8g C, 5.9g F, 20g fiber).',
  },
  {
    id: 'recipe_ke_ugali',
    name: 'Ugali (Stiff Maize Meal Porridge)',
    nativeNames: ['Nsima', 'Sadza', 'Posho', 'Sima'],
    aliases: ['ugali', 'nsima', 'sadza', 'posho', 'pap'],
    category: 'Staple',
    region: 'Sub-Saharan Africa',
    countries: ['KE', 'TZ', 'UG', 'RW', 'MW', 'ZM', 'ZW', 'ZA'],
    preparation: 'cooked',
    calories: 125,
    protein: 2.7,
    carbs: 26.8,
    fat: 0.9,
    fiber: 2.4,
    sugar: 0.4,
    sodium: 6,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 220,
    hasGramWeight: true,
    portions: [{ label: '1 serving wedge (220g)', g: 220, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:ke_ugali',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~580g): 200g white cornmeal (724 kcal) boiled in 450g water; moisture retention ~89%.',
  },
  {
    id: 'recipe_ng_fufu_egusi',
    name: 'Egusi Soup (Melon Seed & Spinach Stew)',
    nativeNames: ['Ofe Egusi'],
    aliases: ['egusi', 'egusi soup', 'melon seed stew'],
    category: 'Home-Cooked Dish',
    region: 'Sub-Saharan Africa',
    countries: ['NG', 'CM', 'GH'],
    preparation: 'cooked',
    calories: 184,
    protein: 8.6,
    carbs: 5.1,
    fat: 14.8,
    fiber: 2.1,
    sugar: 1.4,
    sodium: 380,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 200,
    hasGramWeight: true,
    portions: [{ label: '1 bowl (200g)', g: 200, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:ng_fufu_egusi',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~850g): 140g ground melon seeds (805 kcal) + 45g red palm oil (398 kcal) + 180g chopped greens (41 kcal) + 120g beef (295 kcal) + onion/pepper stock.',
  },
  {
    id: 'recipe_my_nasi_lemak',
    name: 'Nasi Lemak (Coconut Rice with Sambal & Egg)',
    nativeNames: ['ناسي لماك'],
    aliases: ['nasi lemak', 'coconut rice malaysia'],
    category: 'Street Food',
    region: 'Southeast Asia',
    countries: ['MY', 'SG', 'BN'],
    preparation: 'cooked',
    calories: 176,
    protein: 4.8,
    carbs: 22.8,
    fat: 7.2,
    fiber: 1.2,
    sugar: 2.3,
    sodium: 310,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 320,
    hasGramWeight: true,
    portions: [{ label: '1 packet / plate (320g)', g: 320, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:my_nasi_lemak',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g assembled (~320g plate): 180g coconut-milk steamed jasmine rice (318 kcal) + 50g boiled egg (78 kcal) + 35g chili sambal (62 kcal) + 20g fried anchovies & peanuts (105 kcal) + 35g cucumber.',
  },
  {
    id: 'recipe_np_dal_bhat',
    name: 'Dal Bhat (Steamed Rice with Spiced Lentils)',
    nativeNames: ['दाल भात'],
    aliases: ['dal bhat', 'daal bhaat', 'lentil rice nepal'],
    category: 'Home-Cooked Dish',
    region: 'South Asia',
    countries: ['NP', 'BT', 'IN'],
    preparation: 'cooked',
    calories: 128,
    protein: 4.5,
    carbs: 22.9,
    fat: 1.9,
    fiber: 2.6,
    sugar: 0.7,
    sodium: 245,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 350,
    hasGramWeight: true,
    portions: [{ label: '1 standard plate (350g)', g: 350, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:np_dal_bhat',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g plated (350g serving): 210g steamed white rice USDA #20445 (273 kcal) + 140g cooked spiced yellow lentils with 5g ghee (175 kcal).',
  },
  {
    id: 'recipe_lk_kottu',
    name: 'Chicken Kottu Roti (Chopped Roti Stir-Fry)',
    nativeNames: ['කොත්තු රොටි', 'கொத்து ரொட்டி'],
    aliases: ['kottu roti', 'kottu', 'kothu parotta'],
    category: 'Street Food',
    region: 'South Asia',
    countries: ['LK', 'IN'],
    preparation: 'fried',
    calories: 205,
    protein: 9.8,
    carbs: 22.5,
    fat: 8.4,
    fiber: 1.6,
    sugar: 1.8,
    sodium: 460,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 320,
    hasGramWeight: true,
    portions: [{ label: '1 plate (320g)', g: 320, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:lk_kottu',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (320g plate): 140g godamba flatbread (385 kcal) + 80g chicken curry meat (136 kcal) + 1 egg (72 kcal) + 55g leek/cabbage/carrot + 7g oil (62 kcal).',
  },
  {
    id: 'recipe_sa_kabsa',
    name: 'Chicken Kabsa (Spiced Basmati & Roast Chicken)',
    nativeNames: ['كبسة الدجاج'],
    aliases: ['kabsa', 'machboos', 'majboos', 'arabian rice'],
    category: 'Home-Cooked Dish',
    region: 'Middle East & North Africa',
    countries: ['SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'YE'],
    preparation: 'cooked',
    calories: 162,
    protein: 8.4,
    carbs: 19.8,
    fat: 5.4,
    fiber: 0.9,
    sugar: 1.2,
    sodium: 360,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 350,
    hasGramWeight: true,
    portions: [{ label: '1 plate (350g)', g: 350, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:sa_kabsa',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~950g): 280g dry basmati rice (996 kcal) + 320g bone-in chicken (390 kcal) + 18g vegetable oil/ghee (159 kcal) + tomatoes/onion/spices (~45 kcal).',
  },
  {
    id: 'recipe_uz_plov',
    name: 'Central Asian Plov (Osh / Beef & Carrot Pilaf)',
    nativeNames: ['Плов', 'Osh', 'Палау'],
    aliases: ['plov', 'palov', 'uzbek plov', 'osh'],
    category: 'Home-Cooked Dish',
    region: 'Middle East & North Africa',
    countries: ['UZ', 'KZ', 'KG', 'TJ', 'TM'],
    preparation: 'cooked',
    calories: 192,
    protein: 7.2,
    carbs: 21.4,
    fat: 8.6,
    fiber: 1.3,
    sugar: 1.9,
    sodium: 340,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 300,
    hasGramWeight: true,
    portions: [{ label: '1 plate (300g)', g: 300, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:uz_plov',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~1,000g): 300g rice (1080 kcal) + 250g beef shoulder (520 kcal) + 220g carrots (90 kcal) + 25g oil (221 kcal) + onions/spices.',
  },
  {
    id: 'recipe_br_feijoada',
    name: 'Feijoada (Brazilian Black Bean & Pork Stew)',
    nativeNames: ['Feijoada completa'],
    aliases: ['feijoada', 'brazilian black beans'],
    category: 'Home-Cooked Dish',
    region: 'Latin America & Caribbean',
    countries: ['BR', 'PT', 'AO', 'MZ'],
    preparation: 'cooked',
    calories: 148,
    protein: 9.4,
    carbs: 11.8,
    fat: 7.1,
    fiber: 4.5,
    sugar: 0.6,
    sodium: 410,
    vitamins: null,
    minerals: { iron_mg: 2.1 },
    unit: '100g',
    servingSize: 280,
    hasGramWeight: true,
    portions: [{ label: '1 bowl (280g)', g: 280, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:br_feijoada',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g cooked (yield ~1,100g): 250g dry black beans (853 kcal) + 260g pork cuts & sausage (715 kcal) + 80g aromatics/oil (~60 kcal).',
  },
  {
    id: 'recipe_sv_pupusa',
    name: 'Pupusa Revuelta (Stuffed Masa Corn Tortilla)',
    nativeNames: ['Pupusas'],
    aliases: ['pupusa', 'pupusa de queso'],
    category: 'Street Food',
    region: 'Latin America & Caribbean',
    countries: ['SV', 'HN', 'GT'],
    preparation: 'cooked',
    calories: 238,
    protein: 9.2,
    carbs: 28.4,
    fat: 9.6,
    fiber: 2.3,
    sugar: 0.8,
    sodium: 390,
    vitamins: null,
    minerals: null,
    unit: 'piece (115g)',
    servingSize: 115,
    hasGramWeight: true,
    portions: [{ label: '1 pupusa (115g)', g: 115, documented: true }, { label: '2 pupusas (230g)', g: 230, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:sv_pupusa',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 115g griddled piece: 55g hydrated corn masa dough (118 kcal) + 25g mozzarella/quesillo (75 kcal) + 35g cooked pork & beans filling (81 kcal).',
  },
  {
    id: 'recipe_ge_khachapuri',
    name: 'Khachapuri Imeruli (Georgian Cheese Bread)',
    nativeNames: ['ხაჭაპური'],
    aliases: ['khachapuri', 'georgian cheese bread'],
    category: 'Home-Cooked Dish',
    region: 'Europe',
    countries: ['GE', 'AM'],
    preparation: 'baked',
    calories: 274,
    protein: 11.4,
    carbs: 29.8,
    fat: 12.1,
    fiber: 1.2,
    sugar: 1.6,
    sodium: 520,
    vitamins: null,
    minerals: { calcium_mg: 210 },
    unit: '100g',
    servingSize: 150,
    hasGramWeight: true,
    portions: [{ label: '1 wedge (150g)', g: 150, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:ge_khachapuri',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g baked (yield ~580g): 240g wheat flour dough with yogurt & butter (948 kcal) + 230g brined Sulguni/Imeruli-style cheese filling (642 kcal).',
  },
  {
    id: 'recipe_fj_kokoda',
    name: 'Fijian Kokoda (Citrus-Cured Fish in Coconut Cream)',
    nativeNames: ['Kokoda'],
    aliases: ['kokoda', 'ota', 'pacific poisson cru'],
    category: 'Home-Cooked Dish',
    region: 'Oceania',
    countries: ['FJ', 'WS', 'TO', 'PF'],
    preparation: 'raw',
    calories: 138,
    protein: 12.4,
    carbs: 3.2,
    fat: 8.6,
    fiber: 0.8,
    sugar: 1.4,
    sodium: 210,
    vitamins: null,
    minerals: null,
    unit: '100g',
    servingSize: 180,
    hasGramWeight: true,
    portions: [{ label: '1 bowl (180g)', g: 180, documented: true }],
    source: 'recipe_estimate',
    sourceLabel: 'Documented Recipe Estimate',
    sourceId: 'recipe:fj_kokoda',
    sourceUrl: null,
    isEstimate: true,
    calculationNote: 'Per 100g prepared (~450g batch): 240g white-fleshed marine fish (252 kcal) + 120g coconut cream (340 kcal) + 90g lime juice/tomato/onion (29 kcal).',
  },
];

async function fetchFdcBatches(apiKey) {
  const results = [];
  for (const q of FDC_BATCH_QUERIES) {
    try {
      const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(q.query)}&dataType=${encodeURIComponent(q.dataType)}&pageSize=${q.pageSize}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(18_000) });
      if (!res.ok) {
        console.warn(`[FDC] HTTP ${res.status} for "${q.query}"`);
        continue;
      }
      const data = await res.json();
      const mapped = (data.foods || []).map(normalizeFdcFood).filter(Boolean);
      results.push(...mapped);
      console.log(`[FDC] +${mapped.length} (${q.dataType})`);
    } catch (err) {
      console.warn(`[FDC] Failed "${q.query}": ${err.message}`);
    }
    await sleep(600);
  }
  return results;
}

async function fetchCnfBatches() {
  const results = [];
  let foodList = [];
  try {
    const res = await fetch('https://food-nutrition.canada.ca/api/canadian-nutrient-file/food/?lang=en&type=json', {
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) {
      foodList = await res.json();
    }
  } catch (err) {
    console.warn(`[CNF] Food index fetch failed: ${err.message}`);
    return results;
  }

  const matched = [];
  for (const rx of CNF_TARGETS) {
    const found = foodList.find((item) => rx.test(item.food_description));
    if (found && !matched.some((m) => m.food_code === found.food_code)) {
      matched.push(found);
    }
  }

  for (const f of matched) {
    try {
      const [nutRes, srvRes] = await Promise.all([
        fetch(`https://food-nutrition.canada.ca/api/canadian-nutrient-file/nutrientamount/?lang=en&id=${f.food_code}&type=json`, { signal: AbortSignal.timeout(15_000) }),
        fetch(`https://food-nutrition.canada.ca/api/canadian-nutrient-file/servingsize/?lang=en&id=${f.food_code}&type=json`, { signal: AbortSignal.timeout(15_000) }),
      ]);
      const nut = nutRes.ok ? await nutRes.json() : [];
      const srv = srvRes.ok ? await srvRes.json() : [];
      const item = normalizeCnfFood(f, nut, srv);
      if (item) {
        results.push(item);
        console.log(`[CNF] +1 ${item.name}`);
      }
    } catch (err) {
      console.warn(`[CNF] Failed ${f.food_code}: ${err.message}`);
    }
    await sleep(400);
  }
  return results;
}

async function fetchOffBatches(supportEmail, existingItems = []) {
  const results = [];
  const ua = `Kcals/1.0 (${supportEmail})`;
  // Only re-query countries where existing batch has <10 OFF items
  const existingCounts = {};
  for (const it of existingItems) {
    if (it.source !== 'openfoodfacts') continue;
    for (const c of getFoodCountries(it)) existingCounts[c] = (existingCounts[c] || 0) + 1;
  }
  for (const code of OFF_COUNTRY_BATCHES) {
    if ((existingCounts[code] || 0) >= 10) continue;
    const meta = getCountryMeta(code);
    if (!meta?.offSlug) continue;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const url = `https://world.openfoodfacts.org/api/v2/search?countries_tags_en=${encodeURIComponent(meta.offSlug)}&sort_by=unique_scans_n&page_size=25&fields=code,product_name,product_name_en,product_name_fr,product_name_es,product_name_de,product_name_it,product_name_pt,product_name_ja,product_name_ko,product_name_zh,product_name_ar,product_name_th,product_name_vi,product_name_id,product_name_ms,product_name_tr,product_name_hi,product_name_ml,product_name_ta,brands,categories,countries_tags,nutriments,serving_size,serving_quantity,nutrition_data_per,image_thumb_url`;
        const res = await fetch(url, {
          headers: { 'User-Agent': ua },
          signal: AbortSignal.timeout(14_000),
        });
        if (res.status === 429 || res.status === 503) {
          console.warn(`[OFF] HTTP ${res.status} for ${code} (attempt ${attempt})`);
          await sleep(attempt === 1 ? 5500 : 2000);
          continue;
        }
        if (!res.ok) {
          console.warn(`[OFF] HTTP ${res.status} for ${code}`);
          break;
        }
        const data = await res.json();
        const mapped = (data.products || [])
          .map((p) => normalizeOffProduct(p, { fallbackCountry: code }))
          .filter(Boolean);
        results.push(...mapped);
        console.log(`[OFF ${code}] +${mapped.length} packaged/regional items`);
        break;
      } catch (err) {
        console.warn(`[OFF ${code}] Failed (attempt ${attempt}): ${err.message}`);
        await sleep(3000);
      }
    }
    await sleep(3200);
  }
  return results;
}

export function buildCoverageSummary(items) {
  const bySource = {};
  const byRegion = {};
  const byCountry = {};

  for (const item of items) {
    bySource[item.source] = (bySource[item.source] || 0) + 1;
    const reg = item.region || 'Global';
    byRegion[reg] = (byRegion[reg] || 0) + 1;
    for (const c of getFoodCountries(item)) {
      byCountry[c] = (byCountry[c] || 0) + 1;
    }
  }

  const coveredCountries = Object.keys(byCountry).filter((c) => c !== 'GLOBAL').length;
  const totalSelectorCountries = ALL_COUNTRIES.length;

  return {
    generatedAt: new Date().toISOString(),
    totalServerBatchRecords: items.length,
    coveredCountriesCount: coveredCountries,
    totalSelectorCountriesCount: totalSelectorCountries,
    bySource,
    byRegion,
    byCountry,
  };
}

async function main() {
  const fdcKey = readEnvValue('USDA_FDC_API_KEY', ROOT_DIR) || 'DEMO_KEY';
  const supportEmail = getSupportEmail(ROOT_DIR);

  let existingItems = [];
  if (fs.existsSync(OUTPUT_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'));
      existingItems = Array.isArray(prev?.items) ? prev.items : [];
    } catch {
      existingItems = [];
    }
  }

  console.log(`Starting live batch catalog import (merging with ${existingItems.length} existing records)...`);
  const [fdcItems, cnfItems] = await Promise.all([
    fetchFdcBatches(fdcKey),
    fetchCnfBatches(),
  ]);
  const offItems = await fetchOffBatches(supportEmail, existingItems);

  const combined = deduplicateFoods([
    ...existingItems.filter((it) => it.source !== 'cnf'),
    ...fdcItems,
    ...cnfItems,
    ...offItems,
    ...DOCUMENTED_REGIONAL_RECIPES,
  ]);

  const summary = buildCoverageSummary(combined);
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify({ version: 1, summary, items: combined }), 'utf8');
  fs.writeFileSync(STATS_PATH, JSON.stringify(summary, null, 2), 'utf8');

  console.log('Import complete:', JSON.stringify({
    totalServerBatchRecords: summary.totalServerBatchRecords,
    coveredCountriesCount: summary.coveredCountriesCount,
    bySource: summary.bySource,
    byRegion: summary.byRegion,
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
