// Server-proxied APIs + Open Food Facts + BYOK AI Coach + Feedback
import { getAiProxyUrl } from './storage';

function numOrNull(v, roundInt = false) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return null;
  const n = Number(v);
  return roundInt ? Math.round(n) : Math.round(n * 10) / 10;
}

export function resolveApiBaseUrl() {
  const custom = getAiProxyUrl();
  if (custom) return custom.replace(/\/$/, '');
  const envUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_AI_PROXY_URL;
  if (envUrl) return String(envUrl).trim().replace(/\/$/, '');
  return '';
}

export function resolveApiUrl(pathname) {
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const base = resolveApiBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

// ─── Global Multi-Source Catalog Search & Barcode Lookup ───────────
export async function searchGlobalCatalogFoods(query, { country = 'GLOBAL', online = true, limit = 30 } = {}) {
  const params = new URLSearchParams({
    q: query,
    country: country || 'GLOBAL',
    online: online ? '1' : '0',
    limit: String(limit),
  });
  const endpoint = `${resolveApiUrl('/api/foods/search')}?${params.toString()}`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) {
      throw new Error(`Catalog search returned HTTP ${res.status}`);
    }
    const data = await res.json();
    return {
      items: Array.isArray(data.items) ? data.items : [],
      providerWarnings: Array.isArray(data.providerWarnings) ? data.providerWarnings : [],
      degraded: Boolean(data.degraded),
      cached: Boolean(data.cached),
      offlineFallback: false,
    };
  } catch {
    return {
      items: [],
      providerWarnings: ['Global server catalog is unreachable right now — showing offline foods and your private saved items.'],
      degraded: true,
      cached: false,
      offlineFallback: true,
    };
  }
}

export async function searchOpenFoodFacts(query, country = 'GLOBAL') {
  const res = await searchGlobalCatalogFoods(query, { country, online: true });
  return res.items;
}

export async function suggestCatalogFood(payload, authToken = null) {
  const endpoint = resolveApiUrl('/api/foods/suggest');
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Could not submit food suggestion (${res.status}).`);
  }
  return data;
}

export async function fetchCatalogCoverageStats() {
  const res = await fetch(resolveApiUrl('/api/foods/catalog-stats'));
  if (!res.ok) throw new Error(`Catalog stats unavailable (${res.status})`);
  return res.json();
}

// ─── Barcode Lookup ────────────────────────────────────────────────
export async function lookupBarcode(barcode) {
  try {
    const serverRes = await fetch(resolveApiUrl(`/api/foods/barcode/${encodeURIComponent(barcode)}`), {
      signal: AbortSignal.timeout(7000),
    });
    if (serverRes.ok) {
      const data = await serverRes.json();
      if (data?.product) return data.product;
    }
    if (serverRes.status === 404) return null;
  } catch {
    // Fall back gracefully to direct Open Food Facts lookup if local/hosted backend is unreachable
  }

  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Barcode lookup failed (${res.status})`);
  }
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  const p = data.product;
  const n = p.nutriments || {};
  const hasPer100 = n['energy-kcal_100g'] !== undefined;
  const suffix = hasPer100 ? '_100g' : '_serving';
  return {
    id: `barcode_${barcode}`,
    name: p.product_name || `Product ${barcode}`,
    brand: p.brands || '',
    calories: numOrNull(n[`energy-kcal${suffix}`], true),
    protein: numOrNull(n[`proteins${suffix}`]),
    carbs: numOrNull(n[`carbohydrates${suffix}`]),
    fat: numOrNull(n[`fat${suffix}`]),
    fiber: numOrNull(n[`fiber${suffix}`]),
    sugar: numOrNull(n[`sugars${suffix}`]),
    sodium: n[`sodium${suffix}`] != null ? numOrNull(Number(n[`sodium${suffix}`]) * 1000, true) : null,
    servingSize: hasPer100 ? 100 : 1,
    unit: hasPer100 ? '100g' : (p.serving_size || '1 serving'),
    hasGramWeight: hasPer100,
    image: p.image_thumb_url || '',
    source: 'barcode',
    sourceLabel: 'Open Food Facts Barcode (ODbL)',
    sourceId: `off:${barcode}`,
    sourceUrl: `https://world.openfoodfacts.org/product/${encodeURIComponent(barcode)}`,
    isEstimate: false,
    category: p.categories?.split(',')[0] || 'Packaged Food',
    region: 'Global',
    countries: ['GLOBAL'],
  };
}

// ─── Server Health & Photo Scan Endpoints ──────────────────────────
export function resolveAnalyzeEndpoint() {
  return resolveApiUrl('/api/analyze-food');
}

export async function checkAiServerStatus() {
  const endpoint = resolveApiUrl('/api/health');
  try {
    const res = await fetch(endpoint);
    if (!res.ok) return { reachable: false, aiConfigured: false, photoScanConfigured: false };
    const data = await res.json();
    return {
      reachable: true,
      aiConfigured: Boolean(data.aiConfigured),
      photoScanConfigured: Boolean(data.photoScanConfigured),
      photoScanPolicyEnabled: data.photoScanPolicyEnabled !== false,
      photoScanDisabledReason: data.photoScanDisabledReason || null,
      authAvailable: data.authAvailable !== false,
      authProvider: data.authProvider || 'unknown',
      supportEmail: data.supportEmail || 'support@caloriekerala.app',
      version: data.version || '1.0.0',
    };
  } catch {
    return { reachable: false, aiConfigured: false, photoScanConfigured: false };
  }
}

export function resolveAssistantEndpoint() {
  return resolveApiUrl('/api/assistant');
}

function buildAiHeaders({ coachToken = null, authToken = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (coachToken) headers['X-AI-Coach-Session'] = coachToken;
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return headers;
}

export async function testAiCoachConnection({
  provider,
  apiKey,
  model,
  baseUrl,
  coachToken = null,
  authToken = null,
  useExistingSession = false,
}) {
  const endpoint = `${resolveAssistantEndpoint()}/test`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: buildAiHeaders({ coachToken, authToken }),
      body: JSON.stringify({ provider, apiKey, model, baseUrl, useExistingSession }),
    });
  } catch {
    throw new Error('Could not reach the backend server to test your provider key.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error || `Connection test failed (${res.status}).`), { status: res.status });
  }
  return data;
}

export async function connectAiCoachSession({
  provider,
  apiKey,
  model,
  baseUrl,
  authToken = null,
  verify = true,
}) {
  const endpoint = `${resolveAssistantEndpoint()}/connect`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: buildAiHeaders({ authToken }),
      body: JSON.stringify({ provider, apiKey, model, baseUrl, verify }),
    });
  } catch {
    throw new Error('Could not reach the backend server to start an AI Coach session.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error || `Could not connect provider (${res.status}).`), { status: res.status });
  }
  return data;
}

export async function updateAiCoachSession({
  coachToken,
  authToken = null,
  model,
  apiKey,
  baseUrl,
}) {
  const endpoint = `${resolveAssistantEndpoint()}/session`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'PATCH',
      headers: buildAiHeaders({ coachToken, authToken }),
      body: JSON.stringify({ model, apiKey, baseUrl }),
    });
  } catch {
    throw new Error('Could not reach the backend to update your AI Coach session.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(new Error(data?.error || `Could not update AI session (${res.status}).`), { status: res.status });
  }
  return data;
}

export async function disconnectAiCoachSession({ coachToken, authToken = null }) {
  if (!coachToken) return { ok: true, connected: false };
  const endpoint = `${resolveAssistantEndpoint()}/session`;
  try {
    await fetch(endpoint, {
      method: 'DELETE',
      headers: buildAiHeaders({ coachToken, authToken }),
    });
  } catch {
    // Ignore network errors when clearing session client-side
  }
  return { ok: true, connected: false };
}

export async function askFitnessAssistant({
  message,
  contextSummary,
  preferences,
  catalogFoods,
  coachToken,
  authToken = null,
}) {
  if (!coachToken) {
    throw Object.assign(
      new Error('No AI provider connected. Use Connect AI with your own API key to chat.'),
      { status: 401 }
    );
  }
  const endpoint = resolveAssistantEndpoint();
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: buildAiHeaders({ coachToken, authToken }),
      body: JSON.stringify({ message, contextSummary, preferences, catalogFoods }),
    });
  } catch {
    throw new Error('AI Coach server is unreachable right now. Food logging and manual Meal Planner still work locally.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(
      new Error(data?.error || `AI Coach request failed (${res.status}).`),
      { status: res.status }
    );
  }
  return data;
}

export async function analyzeImageWithGemini(base64Image, mimeType = 'image/jpeg', consentAccepted = false) {
  const endpoint = resolveAnalyzeEndpoint();
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ base64Image, mimeType, consentAccepted: Boolean(consentAccepted) }),
    });
  } catch {
    throw new Error('Could not reach the AI server proxy. You can still log via Search or Manual Entry.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `AI analysis failed (${res.status}). Use Search or Manual Entry instead.`);
  }

  const foods = (data.foods || []).map((f, i) => ({
    id: `ai_item_${Date.now()}_${i}`,
    name: f.name || 'Detected food',
    quantity: numOrNull(f.quantity, true) || 100,
    unit: f.unit || 'g',
    calories: numOrNull(f.calories, true),
    protein: numOrNull(f.protein),
    carbs: numOrNull(f.carbs),
    fat: numOrNull(f.fat),
    fiber: numOrNull(f.fiber),
    confidence: f.confidence || 'medium',
    source: 'ai',
    sourceLabel: 'Photo AI Estimate',
    isEstimate: true,
  }));

  return {
    foods,
    notes: data.notes || '',
    model: data.model || 'gemini',
    quota: data.quota || null,
  };
}

// ─── Customer Feedback & Deletion Requests ─────────────────────────
export async function submitFeedback({
  category,
  message,
  replyEmail = '',
  foodId = null,
  foodName = null,
  foodSource = null,
  context = null,
  includeDiagnostics = false,
  website = '',
  authToken = null,
}) {
  const endpoint = resolveApiUrl('/api/feedback');
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        category,
        message,
        replyEmail,
        foodId,
        foodName,
        foodSource,
        context,
        includeDiagnostics,
        website,
      }),
    });
  } catch {
    throw new Error('Feedback server is currently unreachable. Your message draft is preserved below so you can retry or email support directly.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw Object.assign(
      new Error(data?.error || `Could not send feedback (${res.status}).`),
      { status: res.status, supportEmail: data?.supportEmail }
    );
  }
  return data;
}

export async function fetchAdminFeedback({ adminKey, status = 'all', sort = 'newest', authToken = null }) {
  const params = new URLSearchParams({ status, sort });
  const endpoint = `${resolveApiUrl('/api/admin/feedback')}?${params.toString()}`;
  const headers = {};
  if (adminKey) headers['X-Admin-Key'] = adminKey.trim();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(endpoint, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Could not load feedback inbox (${res.status}).`);
  }
  return data;
}

export async function updateAdminFeedbackStatus({ id, status, adminKey, authToken = null }) {
  const endpoint = resolveApiUrl(`/api/admin/feedback/${encodeURIComponent(id)}`);
  const headers = { 'Content-Type': 'application/json' };
  if (adminKey) headers['X-Admin-Key'] = adminKey.trim();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(endpoint, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Could not update feedback status (${res.status}).`);
  }
  return data;
}

export async function submitPublicDeletionRequest({ contact, note = '', website = '' }) {
  const endpoint = resolveApiUrl('/api/public/deletion-request');
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact, note, website }),
    });
  } catch {
    throw new Error('Could not reach the server right now. Email support directly to complete your deletion request.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status}).`);
  }
  return data;
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      resolve({ base64, mimeType: file.type || 'image/jpeg' });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
