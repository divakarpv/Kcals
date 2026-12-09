import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db.mjs';
import { verifyBearerToken } from './authVerifier.mjs';
import { isAdminAuthorized } from './feedbackRoutes.mjs';
import { normalizeFdcFood, normalizeOffProduct } from './foodProviders.mjs';
import {
  applyCorsAndSecurityHeaders,
  enforceRateLimit,
  getSupportEmail,
  isHttpsEnforcedAndInvalid,
  readEnvValue,
} from './security.mjs';
import { readJsonBody } from './geminiHandler.mjs';
import { ALL_COUNTRIES, getCountryMeta } from '../src/data/countries.js';
import {
  getFoodCountries,
  normalizeFoodText,
  rankAndFilterFoods,
} from '../src/data/foodSearchEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_BATCH_PATH = path.join(__dirname, 'data', 'globalCatalogBatches.json');
const seededDbRoots = new Set();

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function buildSearchText(item) {
  return normalizeFoodText([
    item.name,
    item.brand,
    ...(item.nativeNames || []),
    ...(item.aliases || []),
    item.category,
    item.region,
    ...(getFoodCountries(item) || []),
  ].filter(Boolean).join(' '));
}

export function upsertCatalogFoods(db, items = []) {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const stmt = db.prepare(`
    INSERT INTO catalog_foods (
      id, name, brand, preparation, category, region, countries_json,
      source, source_label, source_id, source_url, gtin_upc,
      search_text, record_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      brand = excluded.brand,
      preparation = excluded.preparation,
      category = excluded.category,
      region = excluded.region,
      countries_json = excluded.countries_json,
      source = excluded.source,
      source_label = excluded.source_label,
      source_id = excluded.source_id,
      source_url = excluded.source_url,
      gtin_upc = excluded.gtin_upc,
      search_text = excluded.search_text,
      record_json = excluded.record_json,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  let count = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const item of items) {
      if (!item?.id || !item?.name) continue;
      const countries = getFoodCountries(item);
      stmt.run(
        String(item.id),
        String(item.name),
        String(item.brand || ''),
        String(item.preparation || ''),
        String(item.category || 'Global Food'),
        String(item.region || 'Global'),
        JSON.stringify(countries),
        String(item.source || 'catalog'),
        String(item.sourceLabel || 'Catalog'),
        item.sourceId || null,
        item.sourceUrl || null,
        item.gtinUpc ? String(item.gtinUpc) : null,
        buildSearchText(item),
        JSON.stringify(item),
        now
      );
      count += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
  return count;
}

export function ensureCatalogSeeded(rootDir = process.cwd(), { seedFilePath = null } = {}) {
  const db = getDb(rootDir);
  if (seededDbRoots.has(rootDir)) return db;

  const existingCount = db.prepare('SELECT COUNT(*) AS c FROM catalog_foods').get()?.c || 0;
  if (existingCount === 0) {
    const localSeed = path.join(rootDir, 'server', 'data', 'globalCatalogBatches.json');
    const resolvedSeed = seedFilePath || (fs.existsSync(localSeed) ? localSeed : DEFAULT_BATCH_PATH);
    if (fs.existsSync(resolvedSeed)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(resolvedSeed, 'utf8'));
        if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
          upsertCatalogFoods(db, parsed.items);
        }
      } catch {
        // Ignore invalid optional seed JSON
      }
    }
  }
  seededDbRoots.add(rootDir);
  return db;
}

export function searchCatalogDb(db, query, { preferredCountry = 'GLOBAL', limit = 40 } = {}) {
  const norm = normalizeFoodText(query);
  if (!norm) return [];
  const tokens = norm.split(' ').filter(Boolean);
  const firstToken = tokens[0];
  let rows = db.prepare(`
    SELECT record_json FROM catalog_foods
    WHERE search_text LIKE ?
    LIMIT 350
  `).all(`%${firstToken}%`);

  if (rows.length === 0 && tokens.length > 1) {
    rows = db.prepare('SELECT record_json FROM catalog_foods LIMIT 400').all();
  }

  const parsed = rows.map((r) => {
    try { return JSON.parse(r.record_json); } catch { return null; }
  }).filter(Boolean);

  return rankAndFilterFoods(parsed, query, { preferredCountry, limit });
}

export function getCatalogCoverageStats(db) {
  const rows = db.prepare('SELECT source, region, countries_json FROM catalog_foods').all();
  const bySource = {};
  const byRegion = {};
  const byCountry = {};
  for (const r of rows) {
    bySource[r.source] = (bySource[r.source] || 0) + 1;
    byRegion[r.region || 'Global'] = (byRegion[r.region || 'Global'] || 0) + 1;
    try {
      const codes = JSON.parse(r.countries_json || '[]');
      for (const c of codes) {
        byCountry[c] = (byCountry[c] || 0) + 1;
      }
    } catch {
      // Ignore invalid country JSON
    }
  }
  return {
    totalRecords: rows.length,
    coveredCountriesCount: Object.keys(byCountry).filter((c) => c !== 'GLOBAL').length,
    totalSelectorCountriesCount: ALL_COUNTRIES.length,
    bySource,
    byRegion,
    byCountry,
  };
}

async function fetchExternalSearch(query, countryCode, rootDir, fetchImpl) {
  const fdcKey = readEnvValue('USDA_FDC_API_KEY', rootDir) || 'DEMO_KEY';
  const supportEmail = getSupportEmail(rootDir);
  const ua = `Kcals/1.0 (${supportEmail})`;
  const meta = getCountryMeta(countryCode);
  const countryParam = meta?.offSlug ? `&countries_tags_en=${encodeURIComponent(meta.offSlug)}` : '';

  const fdcUrl = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(fdcKey)}`;
  const offUrl = `https://world.openfoodfacts.org/api/v2/search?search_terms=${encodeURIComponent(query)}${countryParam}&page_size=14&fields=code,product_name,product_name_en,product_name_fr,product_name_es,product_name_de,product_name_it,product_name_pt,product_name_ja,product_name_ko,product_name_zh,product_name_ar,product_name_th,product_name_vi,product_name_hi,product_name_ml,product_name_ta,brands,categories,countries_tags,nutriments,serving_size,serving_quantity,nutrition_data_per,image_thumb_url`;

  const providerWarnings = [];
  const collected = [];

  const [fdcOutcome, offOutcome] = await Promise.allSettled([
    fetchImpl(fdcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: String(query || '').trim(),
        dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)', 'Branded'],
        pageSize: 12,
      }),
      signal: AbortSignal.timeout(8000),
    }),
    fetchImpl(offUrl, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(8000) }),
  ]);

  if (fdcOutcome.status === 'fulfilled' && fdcOutcome.value?.ok) {
    try {
      const fdcData = await fdcOutcome.value.json();
      collected.push(...(fdcData.foods || []).map(normalizeFdcFood).filter(Boolean));
    } catch {
      providerWarnings.push('USDA FoodData Central returned an unreadable response.');
    }
  } else {
    const st = fdcOutcome.status === 'fulfilled' ? fdcOutcome.value?.status : 'timeout/network';
    providerWarnings.push(`USDA FoodData Central unavailable (${st}) — showing local & cached catalog.`);
  }

  if (offOutcome.status === 'fulfilled' && offOutcome.value?.ok) {
    try {
      const offData = await offOutcome.value.json();
      collected.push(
        ...(offData.products || [])
          .map((p) => normalizeOffProduct(p, { fallbackCountry: countryCode !== 'GLOBAL' ? countryCode : null }))
          .filter(Boolean)
      );
    } catch {
      providerWarnings.push('Open Food Facts returned an unreadable response.');
    }
  } else {
    const st = offOutcome.status === 'fulfilled' ? offOutcome.value?.status : 'timeout/network';
    providerWarnings.push(`Open Food Facts unavailable (${st}) — showing local & cached catalog.`);
  }

  return { collected, providerWarnings };
}

function validateSuggestionBody(body = {}) {
  const name = String(body.name || '').trim().slice(0, 120);
  if (name.length < 2) {
    throw Object.assign(new Error('Food name must be at least 2 characters.'), { status: 400 });
  }
  const cal = Number(body.calories);
  if (body.calories === '' || body.calories === undefined || body.calories === null || Number.isNaN(cal) || cal < 0 || cal > 5000) {
    throw Object.assign(new Error('Enter valid calories (0–5000 kcal).'), { status: 400 });
  }
  const optNum = (v, max = 5000) => {
    if (v === '' || v === null || v === undefined || Number.isNaN(Number(v))) return null;
    const n = Number(v);
    if (n < 0 || n > max) return null;
    return Math.round(n * 10) / 10;
  };
  const servingQty = Math.max(0.1, Math.min(5000, Number(body.servingQty) || 100));
  const servingUnit = String(body.servingUnit || '100g').trim().slice(0, 40) || '100g';
  const countryCode = String(body.countryCode || 'GLOBAL').toUpperCase().slice(0, 10);
  const meta = getCountryMeta(countryCode);
  return {
    name,
    nativeName: body.nativeName ? String(body.nativeName).trim().slice(0, 120) : null,
    brand: body.brand ? String(body.brand).trim().slice(0, 80) : null,
    countryCode: meta.code,
    region: meta.region,
    servingQty,
    servingUnit,
    hasGramWeight: body.hasGramWeight !== false,
    calories: Math.round(cal),
    protein: optNum(body.protein, 500),
    carbs: optNum(body.carbs, 500),
    fat: optNum(body.fat, 500),
    fiber: optNum(body.fiber, 500),
    sugar: optNum(body.sugar, 500),
    sodium: optNum(body.sodium, 20000),
    sourceNote: body.sourceNote ? String(body.sourceNote).trim().slice(0, 240) : null,
    sourceUrl: body.sourceUrl ? String(body.sourceUrl).trim().slice(0, 300) : null,
    isEstimate: body.isEstimate !== false,
  };
}

export async function handleFoodCatalogRoutes(req, res, rootDir = process.cwd(), { fetchImpl = fetch, seedFilePath = null } = {}) {
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;

  if (!pathname.startsWith('/api/foods') && !pathname.startsWith('/api/admin/food-suggestions')) {
    return false;
  }

  const { corsBlocked } = applyCorsAndSecurityHeaders(req, res, rootDir);
  if (corsBlocked) {
    sendJson(res, 403, { error: 'Origin not permitted by server CORS policy.' });
    return true;
  }
  if (isHttpsEnforcedAndInvalid(req, rootDir)) {
    sendJson(res, 426, { error: 'HTTPS is required in production.' });
    return true;
  }

  const db = ensureCatalogSeeded(rootDir, { seedFilePath });

  // ── Catalog Coverage Stats ──────────────────────────────────────────
  if (pathname === '/api/foods/catalog-stats' && req.method === 'GET') {
    const stats = getCatalogCoverageStats(db);
    sendJson(res, 200, stats);
    return true;
  }

  // ── Global Catalog + Multi-Source Search ────────────────────────────
  if (pathname === '/api/foods/search' && req.method === 'GET') {
    if (!enforceRateLimit(req, res, 'food_search', { max: 60, windowMs: 60_000 })) {
      return true;
    }
    const query = String(urlObj.searchParams.get('q') || '').trim().slice(0, 100);
    const country = String(urlObj.searchParams.get('country') || 'GLOBAL').toUpperCase().slice(0, 10);
    const includeOnline = urlObj.searchParams.get('online') !== '0';
    const limit = Math.max(1, Math.min(60, Number(urlObj.searchParams.get('limit')) || 30));

    if (!query) {
      sendJson(res, 200, { items: [], providerWarnings: [], cached: false });
      return true;
    }

    let providerWarnings = [];
    let cached = true;

    if (includeOnline && query.length >= 2) {
      const cacheKey = `search:${country}:${normalizeFoodText(query)}`;
      const nowMs = Date.now();
      const cacheRow = db.prepare('SELECT payload_json, expires_at FROM catalog_provider_cache WHERE cache_key = ?').get(cacheKey);
      if (!cacheRow || Number(cacheRow.expires_at) < nowMs) {
        cached = false;
        const ext = await fetchExternalSearch(query, country, rootDir, fetchImpl);
        providerWarnings = ext.providerWarnings;
        if (ext.collected.length > 0) {
          upsertCatalogFoods(db, ext.collected);
          db.prepare(`
            INSERT INTO catalog_provider_cache (cache_key, payload_json, expires_at, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET payload_json = excluded.payload_json, expires_at = excluded.expires_at
          `).run(cacheKey, JSON.stringify({ count: ext.collected.length }), nowMs + 7 * 24 * 3600_000, new Date().toISOString());
        }
      }
    }

    const items = searchCatalogDb(db, query, { preferredCountry: country, limit });
    sendJson(res, 200, {
      items,
      providerWarnings,
      degraded: providerWarnings.length > 0,
      cached,
    });
    return true;
  }

  // ── Barcode Lookup (SQLite cache -> USDA Branded + Open Food Facts) ─
  const barcodeMatch = pathname.match(/^\/api\/foods\/barcode\/([A-Za-z0-9_-]{4,32})$/);
  if (barcodeMatch && req.method === 'GET') {
    if (!enforceRateLimit(req, res, 'food_barcode', { max: 40, windowMs: 60_000 })) {
      return true;
    }
    const code = barcodeMatch[1];
    const cachedRow = db.prepare(`
      SELECT record_json FROM catalog_foods
      WHERE gtin_upc = ? OR source_id = ? OR id = ?
      LIMIT 1
    `).get(code, `off:${code}`, `barcode_${code}`);
    if (cachedRow) {
      sendJson(res, 200, { product: JSON.parse(cachedRow.record_json), cached: true });
      return true;
    }

    const fdcKey = readEnvValue('USDA_FDC_API_KEY', rootDir) || 'DEMO_KEY';
    const ua = `Kcals/1.0 (${getSupportEmail(rootDir)})`;
    const candidates = [];
    const warnings = [];

    const [fdcRes, offRes] = await Promise.allSettled([
      fetchImpl(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(fdcKey)}&query=${encodeURIComponent(code)}&dataType=Branded&pageSize=3`, { signal: AbortSignal.timeout(4500) }),
      fetchImpl(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(4500) }),
    ]);

    if (fdcRes.status === 'fulfilled' && fdcRes.value?.ok) {
      try {
        const fdcData = await fdcRes.value.json();
        const match = (fdcData.foods || []).find((f) => String(f.gtinUpc || '').replace(/^0+/, '') === code.replace(/^0+/, ''));
        const normalized = normalizeFdcFood(match);
        if (normalized) candidates.push(normalized);
      } catch {
        warnings.push('USDA Branded barcode lookup failed.');
      }
    }

    if (offRes.status === 'fulfilled' && offRes.value?.ok) {
      try {
        const offData = await offRes.value.json();
        if (offData.status === 1 && offData.product) {
          const normalized = normalizeOffProduct(offData.product, { isBarcode: true });
          if (normalized) candidates.push(normalized);
        }
      } catch {
        warnings.push('Open Food Facts barcode lookup failed.');
      }
    } else if (offRes.status === 'rejected' || (offRes.value && !offRes.value.ok && offRes.value.status !== 404)) {
      warnings.push('Open Food Facts barcode service is currently unreachable.');
    }

    if (candidates.length === 0) {
      sendJson(res, 404, { product: null, providerWarnings: warnings, error: 'Barcode not found.' });
      return true;
    }

    // Prefer official USDA Branded nutrition label when both USDA & OFF match
    const best = candidates[0];
    upsertCatalogFoods(db, [best]);
    sendJson(res, 200, { product: best, cached: false, providerWarnings: warnings });
    return true;
  }

  // ── Suggest a Food (Pending Moderation Queue) ───────────────────────
  if (pathname === '/api/foods/suggest' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'food_suggest', { max: 10, windowMs: 15 * 60_000 })) {
      return true;
    }
    try {
      let uid = null;
      if (req.headers?.authorization) {
        try {
          uid = (await verifyBearerToken(req, rootDir))?.uid || null;
        } catch {
          uid = null;
        }
      }
      const body = await readJsonBody(req, 32 * 1024);
      const clean = validateSuggestionBody(body);
      const id = `sug_${crypto.randomBytes(6).toString('hex')}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO food_suggestions (
          id, uid, name, native_name, brand, country_code, region,
          serving_qty, serving_unit, has_gram_weight,
          calories, protein, carbs, fat, fiber, sugar, sodium,
          source_note, source_url, is_estimate, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(
        id, uid, clean.name, clean.nativeName, clean.brand, clean.countryCode, clean.region,
        clean.servingQty, clean.servingUnit, clean.hasGramWeight ? 1 : 0,
        clean.calories, clean.protein, clean.carbs, clean.fat, clean.fiber, clean.sugar, clean.sodium,
        clean.sourceNote, clean.sourceUrl, clean.isEstimate ? 1 : 0, now, now
      );

      sendJson(res, 201, {
        ok: true,
        suggestion: { id, name: clean.name, status: 'pending', createdAt: now },
      });
    } catch (e) {
      sendJson(res, e.status || 400, { error: e.message || 'Could not submit food suggestion.' });
    }
    return true;
  }

  // ── Admin Moderation Routes for Suggested Foods ─────────────────────
  if (pathname.startsWith('/api/admin/food-suggestions')) {
    if (!enforceRateLimit(req, res, 'food_suggest_admin', { max: 40, windowMs: 60_000 })) {
      return true;
    }
    let verifiedUser = null;
    if (req.headers?.authorization) {
      try { verifiedUser = await verifyBearerToken(req, rootDir); } catch { verifiedUser = null; }
    }
    if (!isAdminAuthorized(req, verifiedUser, rootDir)) {
      sendJson(res, 403, { error: 'Owner review authorization required.' });
      return true;
    }

    if (pathname === '/api/admin/food-suggestions' && req.method === 'GET') {
      const status = urlObj.searchParams.get('status') || 'pending';
      const rows = status === 'all'
        ? db.prepare('SELECT * FROM food_suggestions ORDER BY created_at DESC LIMIT 100').all()
        : db.prepare('SELECT * FROM food_suggestions WHERE status = ? ORDER BY created_at DESC LIMIT 100').all(status);
      sendJson(res, 200, { items: rows });
      return true;
    }

    const match = pathname.match(/^\/api\/admin\/food-suggestions\/([^/]+)$/);
    if (match && req.method === 'PATCH') {
      try {
        const body = await readJsonBody(req, 8 * 1024);
        const nextStatus = String(body.status || '').trim();
        if (!['approved', 'rejected'].includes(nextStatus)) {
          throw Object.assign(new Error('Status must be approved or rejected.'), { status: 400 });
        }
        const sug = db.prepare('SELECT * FROM food_suggestions WHERE id = ?').get(match[1]);
        if (!sug) {
          throw Object.assign(new Error('Food suggestion not found.'), { status: 404 });
        }

        const now = new Date().toISOString();
        db.prepare('UPDATE food_suggestions SET status = ?, reviewer_note = ?, updated_at = ? WHERE id = ?')
          .run(nextStatus, body.reviewerNote ? String(body.reviewerNote).slice(0, 200) : null, now, sug.id);

        if (nextStatus === 'approved') {
          const promoted = {
            id: `community_${sug.id}`,
            name: sug.name,
            nativeNames: sug.native_name ? [sug.native_name] : [],
            aliases: sug.native_name ? [sug.native_name] : [],
            brand: sug.brand || '',
            preparation: '',
            category: 'Community Catalog',
            region: sug.region || 'Global',
            countries: [sug.country_code || 'GLOBAL'],
            calories: sug.calories,
            protein: sug.protein,
            carbs: sug.carbs,
            fat: sug.fat,
            fiber: sug.fiber,
            sugar: sug.sugar,
            sodium: sug.sodium,
            vitamins: null,
            minerals: null,
            unit: sug.serving_unit,
            servingSize: sug.serving_qty,
            hasGramWeight: Boolean(sug.has_gram_weight),
            source: 'community_approved',
            sourceLabel: 'Reviewed Suggestion',
            sourceId: `suggestion:${sug.id}`,
            sourceUrl: sug.source_url || null,
            isEstimate: Boolean(sug.is_estimate),
            calculationNote: sug.source_note || null,
          };
          upsertCatalogFoods(db, [promoted]);
        }

        sendJson(res, 200, { ok: true, id: sug.id, status: nextStatus });
      } catch (e) {
        sendJson(res, e.status || 400, { error: e.message || 'Could not update suggestion.' });
      }
      return true;
    }

    sendJson(res, 404, { error: 'Suggestion admin route not found.' });
    return true;
  }

  return false;
}
