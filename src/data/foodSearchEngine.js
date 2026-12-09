import { getCountryMeta } from './countries.js';

/**
 * Shared multilingual normalization, scoring, regional boosting, and
 * smart deduplication engine for Kcals global + Kerala food search.
 */

const TRANSLITERATION_REPLACEMENTS = [
  [/biryani/g, 'biriyani'],
  [/aviyal/g, 'avial'],
  [/sambhar/g, 'sambar'],
  [/porotta/g, 'parotta'],
  [/shwarma/g, 'shawarma'],
  [/borshch/g, 'borscht'],
  [/gimchi/g, 'kimchi'],
  [/enjera/g, 'injera'],
  [/jiaozi/g, 'gyoza'],
  [/kuskus/g, 'couscous'],
  [/doner/g, 'döner'],
  [/sebiche/g, 'ceviche'],
  [/foufou/g, 'fufu'],
  [/sadza/g, 'ugali'],
  [/nsima/g, 'ugali'],
  [/benachin/g, 'jollof'],
];

const SOURCE_PRIORITY = {
  ifct: 100,
  usda_fdc: 95,
  usda_foundation: 98,
  usda_sr_legacy: 95,
  usda_fndds: 90,
  cnf: 94,
  manufacturer: 92,
  usda_branded: 86,
  community_approved: 80,
  openfoodfacts: 72,
  barcode: 72,
  recipe_estimate: 65,
  user_food: 110,
  user_recipe: 110,
  manual: 110,
};

export function normalizeFoodText(str) {
  let out = String(str || '')
    .normalize('NFKD')
    // Strip combining marks ONLY on Latin/Greek/Cyrillic? No, keep Malayalam/Arabic/Thai vowel marks!
    // Actually only strip Latin combining diacritics (\u0300-\u036f) so accented Latin matches plain ASCII
    // while Malayalam virama/vowel signs (ു, ൂ, ്, etc.) stay exact!
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  for (const [pattern, replacement] of TRANSLITERATION_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }

  return out
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPreparationTag(food) {
  if (food?.preparation) return String(food.preparation).toLowerCase().trim();
  const name = String(food?.name || '').toLowerCase();
  const markers = [
    ['raw', /\b(raw|uncooked|fresh)\b/],
    ['cooked', /\b(cooked|boiled|steamed|simmered|stewed|braised)\b/],
    ['fried', /\b(fried|deep fried|stir fried|pan fried|crispy)\b/],
    ['baked', /\b(baked|roasted|grilled|broiled|toasted)\b/],
    ['dried', /\b(dried|dehydrated|dry)\b/],
  ];
  for (const [tag, rx] of markers) {
    if (rx.test(name)) return tag;
  }
  return '';
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getFoodCountries(food) {
  if (Array.isArray(food?.countries) && food.countries.length > 0) {
    return food.countries.map((c) => String(c).toUpperCase());
  }
  const region = String(food?.region || '').toLowerCase();
  if (region === 'kerala' || region === 'india') return ['IN'];
  return ['GLOBAL'];
}

export function scoreFoodMatch(food, rawQuery, { preferredCountry = 'GLOBAL' } = {}) {
  const q = normalizeFoodText(rawQuery);
  if (!q) return 0;

  const fullName = normalizeFoodText(food.name);
  const baseName = normalizeFoodText(String(food.name || '').replace(/\s*\([^)]*\)/g, ''));
  const brandNorm = normalizeFoodText(food.brand || '');
  const aliases = [
    ...(food.aliases || []),
    ...(food.nativeNames || []),
  ].map(normalizeFoodText).filter(Boolean);
  const candidates = [baseName, fullName, ...aliases, brandNorm].filter(Boolean);

  let textScore = 0;

  // Tier 1: Exact name or exact alias match
  if (candidates.some((c) => c === q)) textScore = 100;
  // Tier 2: Starts with query
  else if (candidates.some((c) => c.startsWith(q))) textScore = 82;
  // Tier 3: Word/phrase boundary match (English & native scripts)
  else {
    const phraseRe = new RegExp(`(?:^|\\s)${escapeRegex(q)}(?:$|\\s)`);
    if (candidates.some((c) => phraseRe.test(c))) {
      textScore = 66;
    } else {
      const tokens = q.split(' ').filter(Boolean);
      const combined = `${fullName} ${aliases.join(' ')} ${brandNorm}`;
      if (tokens.length > 1 && tokens.every((t) => combined.includes(t))) {
        textScore = 52;
      } else if (candidates.some((c) => c.includes(q))) {
        textScore = 36;
      } else if (
        normalizeFoodText(food.category).includes(q)
        || normalizeFoodText(food.region).includes(q)
      ) {
        textScore = 16;
      }
    }
  }

  if (textScore === 0) return 0;

  // Optional country / region boost (never excludes global matches)
  let boost = 0;
  const pref = String(preferredCountry || 'GLOBAL').toUpperCase();
  if (pref && pref !== 'GLOBAL') {
    const foodCountries = getFoodCountries(food);
    const prefMeta = getCountryMeta(pref);
    if (foodCountries.includes(pref)) {
      boost += 18;
    } else if (
      prefMeta?.region
      && prefMeta.region !== 'Global'
      && String(food.region || '').toLowerCase() === prefMeta.region.toLowerCase()
    ) {
      boost += 8;
    }
  }

  // Slight boost for private user foods when exact/strong match
  if (food.source === 'user_food' || food.source === 'user_recipe') {
    boost += 6;
  }

  return textScore + boost;
}

function buildDedupeKey(food) {
  const normBase = normalizeFoodText(String(food.name || '').replace(/\s*\([^)]*\)/g, ''));
  const prep = extractPreparationTag(food);
  const brand = normalizeFoodText(food.brand || '');
  const countries = getFoodCountries(food).sort().join(',');
  return `${normBase}|${prep}|${brand}|${countries}`;
}

export function getSourceRank(food) {
  const src = String(food?.source || '').toLowerCase();
  return SOURCE_PRIORITY[src] ?? 50;
}

/**
 * Collapse equivalent duplicate records while keeping distinct nutrition
 * variants separate (raw vs cooked, fried vs steamed, different brands,
 * or distinct country/regional preparations).
 */
export function deduplicateFoods(items = []) {
  const byId = new Map();
  for (const item of items) {
    if (!item || !item.id) continue;
    const prev = byId.get(item.id);
    if (!prev || getSourceRank(item) >= getSourceRank(prev)) {
      byId.set(item.id, item);
    }
  }

  const byKey = new Map();
  for (const item of byId.values()) {
    const key = buildDedupeKey(item);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }
    const existingScore = (existing._score || 0) * 10 + getSourceRank(existing);
    const candidateScore = (item._score || 0) * 10 + getSourceRank(item);
    if (candidateScore > existingScore) {
      byKey.set(key, item);
    }
  }

  return [...byKey.values()];
}

export function rankAndFilterFoods(foods, query, { preferredCountry = 'GLOBAL', limit = 40 } = {}) {
  if (!query || !String(query).trim()) return [];
  const scored = [];
  for (const food of foods) {
    const score = scoreFoodMatch(food, query, { preferredCountry });
    if (score > 0) {
      scored.push({ ...food, _score: score });
    }
  }
  scored.sort((a, b) => {
    if (b._score !== a._score) return b._score - a._score;
    const rankDiff = getSourceRank(b) - getSourceRank(a);
    if (rankDiff !== 0) return rankDiff;
    return String(a.name || '').length - String(b.name || '').length;
  });

  return deduplicateFoods(scored)
    .map(({ _score, ...rest }) => rest)
    .slice(0, limit);
}
