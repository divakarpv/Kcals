import { getCountryMeta, mapOffCountryTagsToCodes } from '../src/data/countries.js';
import { extractPreparationTag } from '../src/data/foodSearchEngine.js';

function numOrNull(v, decimals = 1) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (decimals === 0) return Math.round(n);
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function cleanNutriMap(obj) {
  const entries = Object.entries(obj || {}).filter(([, val]) => val !== null && val !== undefined);
  return entries.length ? Object.fromEntries(entries) : null;
}

function guessFoodCategory(desc = '', rawCat = '') {
  const txt = `${desc} ${rawCat}`.toLowerCase();
  if (/\b(tea|coffee|juice|soda|cola|milk|drink|beverage|smoothie|lassi|beer|wine|water)\b/.test(txt)) return 'Drink';
  if (/\b(rice|wheat|oat|flour|bread|noodle|pasta|tortilla|roti|naan|bagel|couscous|quinoa)\b/.test(txt)) return 'Staple';
  if (/\b(chips|biscuit|cookie|chocolate|candy|snack|bar|cracker|cereal)\b/.test(txt)) return 'Packaged Food';
  if (/\b(burger|pizza|taco|burrito|shawarma|falafel|ramen|pho|sushi|curry|biryani|stew|soup)\b/.test(txt)) return 'Prepared Meal';
  if (rawCat) return String(rawCat).split(',')[0].trim().slice(0, 40) || 'Global Food';
  return 'Global Food';
}

// ─── USDA FoodData Central Adapter (CC0 1.0 Public Domain) ───────────
export function normalizeFdcFood(fdcFood) {
  if (!fdcFood || !fdcFood.fdcId || !fdcFood.description) return null;
  const nutrients = Array.isArray(fdcFood.foodNutrients) ? fdcFood.foodNutrients : [];
  const byNum = new Map();
  for (const n of nutrients) {
    const code = String(n.nutrientNumber || n.number || '').trim();
    if (!code) continue;
    const val = n.value ?? n.amount;
    if (val === null || val === undefined || Number.isNaN(Number(val))) continue;
    byNum.set(code, { val: Number(val), unit: String(n.unitName || '').toUpperCase() });
  }

  let calories = numOrNull(byNum.get('208')?.val ?? byNum.get('957')?.val ?? byNum.get('958')?.val, 0);
  if (calories === null && byNum.get('268')?.unit === 'KJ') {
    calories = numOrNull(byNum.get('268').val / 4.184, 0);
  }
  if (calories === null) return null;

  const protein = numOrNull(byNum.get('203')?.val, 1);
  const carbs = numOrNull(byNum.get('205')?.val, 1);
  const fat = numOrNull(byNum.get('204')?.val, 1);
  const fiber = numOrNull(byNum.get('291')?.val, 1);
  const sugar = numOrNull(byNum.get('269')?.val ?? byNum.get('2000')?.val, 1);
  const sodium = numOrNull(byNum.get('307')?.val, 0);

  const vitamins = cleanNutriMap({
    vitaminC_mg: numOrNull(byNum.get('401')?.val, 1),
    vitaminA_ug: numOrNull(byNum.get('320')?.val, 0),
    vitaminD_ug: numOrNull(byNum.get('328')?.val, 1),
    folate_ug: numOrNull(byNum.get('417')?.val, 0),
    vitaminB12_ug: numOrNull(byNum.get('418')?.val, 2),
  });
  const minerals = cleanNutriMap({
    calcium_mg: numOrNull(byNum.get('301')?.val, 0),
    iron_mg: numOrNull(byNum.get('303')?.val, 1),
    potassium_mg: numOrNull(byNum.get('306')?.val, 0),
    magnesium_mg: numOrNull(byNum.get('304')?.val, 0),
    zinc_mg: numOrNull(byNum.get('309')?.val, 1),
  });

  const dataType = String(fdcFood.dataType || 'Foundation');
  const isBranded = dataType.toLowerCase() === 'branded';
  const isGenericFoundation = dataType === 'Foundation' || dataType === 'SR Legacy';

  const measures = Array.isArray(fdcFood.foodMeasures) ? fdcFood.foodMeasures : [];
  const portions = [];
  for (const m of measures.slice(0, 4)) {
    const g = Math.round(Number(m.gramWeight || 0));
    const labelText = String(m.disseminationText || m.modifier || '').trim();
    if (g > 0 && labelText && !labelText.toLowerCase().includes('not specified')) {
      portions.push({ label: `${labelText} (${g}g)`, g, documented: true });
    }
  }

  let unit = '100g';
  let servingSize = 100;
  let hasGramWeight = true;

  if (isBranded && fdcFood.servingSize && fdcFood.servingSizeUnit) {
    const sQty = Math.round(Number(fdcFood.servingSize));
    const sUnit = String(fdcFood.servingSizeUnit).toLowerCase().trim();
    if (sQty > 0 && (sUnit === 'g' || sUnit === 'ml' || sUnit === 'grm')) {
      const normalizedUnit = sUnit === 'ml' ? 'ml' : 'g';
      if (normalizedUnit === 'ml') unit = '100ml';
      servingSize = sQty;
      const household = fdcFood.householdServingFullText ? `${fdcFood.householdServingFullText} (${sQty}${normalizedUnit})` : `1 serving (${sQty}${normalizedUnit})`;
      portions.unshift({ label: household, g: sQty, documented: true });
    }
  }

  let source = 'usda_foundation';
  let sourceLabel = 'USDA FoodData Central (Foundation)';
  if (dataType === 'SR Legacy') {
    source = 'usda_sr_legacy';
    sourceLabel = 'USDA FoodData Central (SR Legacy)';
  } else if (dataType.includes('Survey') || dataType.includes('FNDDS')) {
    source = 'usda_fndds';
    sourceLabel = 'USDA FoodData Central (FNDDS)';
  } else if (isBranded) {
    source = 'usda_branded';
    sourceLabel = 'USDA FoodData Central (Branded Label)';
  }

  const brand = fdcFood.brandOwner || fdcFood.brandName || '';
  const countries = isGenericFoundation ? ['US', 'GLOBAL'] : ['US'];
  const preparation = extractPreparationTag({ name: fdcFood.description });

  return {
    id: `fdc_${fdcFood.fdcId}`,
    name: String(fdcFood.description).trim(),
    brand: String(brand).trim(),
    preparation,
    category: guessFoodCategory(fdcFood.description, fdcFood.foodCategory),
    region: isGenericFoundation ? 'Global' : 'North America',
    countries,
    calories,
    protein,
    carbs,
    fat,
    fiber,
    sugar,
    sodium,
    vitamins,
    minerals,
    unit,
    servingSize,
    hasGramWeight,
    portions: portions.length ? portions : undefined,
    aliases: fdcFood.commonNames ? String(fdcFood.commonNames).split(',').map((s) => s.trim()).filter(Boolean) : [],
    gtinUpc: fdcFood.gtinUpc || null,
    source,
    sourceLabel,
    sourceId: `fdc:${fdcFood.fdcId}`,
    sourceUrl: `https://fdc.nal.usda.gov/food-details/${fdcFood.fdcId}/nutrients`,
    isEstimate: false,
  };
}

// ─── Health Canada CNF Adapter (Open Government Licence - Canada) ────
export function normalizeCnfFood(foodObj, nutrientRows = [], servingRows = []) {
  if (!foodObj || !foodObj.food_code || !foodObj.food_description) return null;
  const byId = new Map();
  for (const row of nutrientRows) {
    if (row.nutrient_name_id === undefined) continue;
    byId.set(Number(row.nutrient_name_id), Number(row.nutrient_value));
  }

  const calories = numOrNull(byId.get(208), 0);
  if (calories === null) return null;

  const portions = [];
  for (const s of (Array.isArray(servingRows) ? servingRows : []).slice(0, 4)) {
    const desc = String(s.measure_name || s.measure_description || '').trim();
    const conv = Number(s.conversion_factor_value || 0);
    if (desc && conv > 0 && !desc.toLowerCase().includes('no serving specified')) {
      const g = Math.round(conv * 100);
      if (g > 0) portions.push({ label: `${desc} (${g}g)`, g, documented: true });
    }
  }

  return {
    id: `cnf_${foodObj.food_code}`,
    name: String(foodObj.food_description).trim(),
    brand: '',
    preparation: extractPreparationTag({ name: foodObj.food_description }),
    category: guessFoodCategory(foodObj.food_description),
    region: 'North America',
    countries: ['CA'],
    calories,
    protein: numOrNull(byId.get(203), 1),
    carbs: numOrNull(byId.get(205), 1),
    fat: numOrNull(byId.get(204), 1),
    fiber: numOrNull(byId.get(291), 1),
    sugar: numOrNull(byId.get(269), 1),
    sodium: numOrNull(byId.get(307), 0),
    vitamins: cleanNutriMap({
      vitaminC_mg: numOrNull(byId.get(401), 1),
      vitaminA_ug: numOrNull(byId.get(814) ?? byId.get(320), 0),
      vitaminD_ug: numOrNull(byId.get(339) ?? byId.get(328), 1),
      folate_ug: numOrNull(byId.get(417) ?? byId.get(806), 0),
      vitaminB12_ug: numOrNull(byId.get(418), 2),
    }),
    minerals: cleanNutriMap({
      calcium_mg: numOrNull(byId.get(301), 0),
      iron_mg: numOrNull(byId.get(303), 1),
      potassium_mg: numOrNull(byId.get(306), 0),
      magnesium_mg: numOrNull(byId.get(304), 0),
      zinc_mg: numOrNull(byId.get(309), 1),
    }),
    unit: '100g',
    servingSize: portions[0]?.g || 100,
    hasGramWeight: true,
    portions: portions.length ? portions : undefined,
    aliases: [],
    source: 'cnf',
    sourceLabel: 'Canadian Nutrient File (Health Canada, OGL-Canada)',
    sourceId: `cnf:${foodObj.food_code}`,
    sourceUrl: 'https://food-nutrition.canada.ca/cnf-fce/',
    isEstimate: false,
  };
}

// ─── Open Food Facts Adapter (ODbL / DbCL v1.0) ──────────────────────
const OFF_LANG_NAME_KEYS = [
  'product_name_en', 'product_name_fr', 'product_name_es', 'product_name_de',
  'product_name_it', 'product_name_pt', 'product_name_nl', 'product_name_pl',
  'product_name_ru', 'product_name_ar', 'product_name_ja', 'product_name_ko',
  'product_name_zh', 'product_name_th', 'product_name_vi', 'product_name_id',
  'product_name_ms', 'product_name_tr', 'product_name_hi', 'product_name_ml',
  'product_name_ta',
];

export function normalizeOffProduct(p, { fallbackCountry = null, isBarcode = false } = {}) {
  if (!p) return null;
  const code = String(p.code || p._id || '').trim();
  const n = p.nutriments || {};

  const hasPer100 = n['energy-kcal_100g'] !== undefined && n['energy-kcal_100g'] !== null;
  const hasPerServing = n['energy-kcal_serving'] !== undefined && n['energy-kcal_serving'] !== null;
  if (!hasPer100 && !hasPerServing) return null;

  const localized = OFF_LANG_NAME_KEYS
    .map((k) => p[k])
    .filter((v) => typeof v === 'string' && v.trim().length > 0);
  const name = String(p.product_name || p.product_name_en || localized[0] || '').trim();
  if (!name) return null;

  const nativeNames = [...new Set(localized.filter((v) => v.trim() !== name))];
  const countries = mapOffCountryTagsToCodes(p.countries_tags || []);
  if (fallbackCountry && !countries.includes(fallbackCountry)) {
    countries.unshift(fallbackCountry);
  }
  if (countries.length === 0) countries.push('GLOBAL');

  const firstMeta = getCountryMeta(countries[0]);
  const region = firstMeta?.region || 'Global';

  const suffix = hasPer100 ? '_100g' : '_serving';
  const calories = numOrNull(n[`energy-kcal${suffix}`], 0);
  if (calories === null) return null;

  const sodiumG = n[`sodium${suffix}`];
  const saltG = n[`salt${suffix}`];
  const sodiumMg = sodiumG !== undefined && sodiumG !== null
    ? numOrNull(Number(sodiumG) * 1000, 0)
    : (saltG !== undefined && saltG !== null ? numOrNull(Number(saltG) * 393.4, 0) : null);

  const vitamins = cleanNutriMap({
    vitaminC_mg: n[`vitamin-c${suffix}`] != null ? numOrNull(Number(n[`vitamin-c${suffix}`]) * 1000, 1) : null,
    vitaminA_ug: n[`vitamin-a${suffix}`] != null ? numOrNull(Number(n[`vitamin-a${suffix}`]) * 1_000_000, 0) : null,
    vitaminD_ug: n[`vitamin-d${suffix}`] != null ? numOrNull(Number(n[`vitamin-d${suffix}`]) * 1_000_000, 1) : null,
  });
  const minerals = cleanNutriMap({
    calcium_mg: n[`calcium${suffix}`] != null ? numOrNull(Number(n[`calcium${suffix}`]) * 1000, 0) : null,
    iron_mg: n[`iron${suffix}`] != null ? numOrNull(Number(n[`iron${suffix}`]) * 1000, 1) : null,
    potassium_mg: n[`potassium${suffix}`] != null ? numOrNull(Number(n[`potassium${suffix}`]) * 1000, 0) : null,
  });

  const sQtyNum = p.serving_quantity ? Math.round(Number(p.serving_quantity)) : null;
  const sLabel = p.serving_size ? String(p.serving_size).trim() : null;
  const nutritionPer = String(p.nutrition_data_per || '').toLowerCase();
  const isDrink = /ml|l\b|drink|beverage|juice|milk|tea|coffee|soda|water/i.test(`${name} ${p.categories || ''} ${sLabel || ''}`);

  let unit = hasPer100 ? (nutritionPer === '100ml' || isDrink ? '100ml' : '100g') : (sLabel || '1 serving');
  let servingSize = hasPer100 ? (sQtyNum && sQtyNum > 0 ? sQtyNum : 100) : 1;
  const hasGramWeight = hasPer100;

  const portions = [];
  if (hasPer100 && sQtyNum > 0) {
    portions.push({ label: sLabel || `1 serving (${sQtyNum}${unit === '100ml' ? 'ml' : 'g'})`, g: sQtyNum, documented: true });
    portions.push({ label: `100 ${unit === '100ml' ? 'ml' : 'g'}`, g: 100, documented: true });
  } else if (!hasPer100) {
    portions.push({ label: sLabel || '1 serving', g: 1, documented: false });
  }

  return {
    id: isBarcode ? `barcode_${code}` : `off_${code}`,
    name,
    nativeNames,
    aliases: nativeNames,
    brand: String(p.brands || '').split(',')[0].trim(),
    preparation: '',
    category: guessFoodCategory(name, p.categories),
    region,
    countries,
    calories,
    protein: numOrNull(n[`proteins${suffix}`], 1),
    carbs: numOrNull(n[`carbohydrates${suffix}`], 1),
    fat: numOrNull(n[`fat${suffix}`], 1),
    fiber: numOrNull(n[`fiber${suffix}`], 1),
    sugar: numOrNull(n[`sugars${suffix}`], 1),
    sodium: sodiumMg,
    vitamins,
    minerals,
    unit,
    servingSize,
    hasGramWeight,
    portions: portions.length ? portions : undefined,
    image: p.image_thumb_url || '',
    source: isBarcode ? 'barcode' : 'openfoodfacts',
    sourceLabel: isBarcode ? 'Open Food Facts Barcode (ODbL)' : 'Open Food Facts (ODbL)',
    sourceId: `off:${code}`,
    sourceUrl: code ? `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}` : 'https://world.openfoodfacts.org/',
    isEstimate: false,
  };
}
