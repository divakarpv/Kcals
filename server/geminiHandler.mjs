import fs from 'node:fs';
import path from 'node:path';
import { checkAssistantSafety } from '../src/data/assistantSafety.js';
import { invokeProviderAssistant } from './aiProviders.mjs';

/**
 * Load GEMINI_API_KEY from process.env or server-side .env files (.env.local / .env).
 * Intentionally never exposed to Vite client bundles.
 */
export function resolveServerGeminiKey(rootDir = process.cwd()) {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();

  for (const fileName of ['.env.local', '.env']) {
    const filePath = path.join(rootDir, fileName);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key === 'GEMINI_API_KEY') {
        return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return '';
}

const FOOD_PROMPT = `You are a nutrition expert specializing in Indian and Kerala cuisine.
Analyze this food image and estimate nutritional information.

Return ONLY a valid JSON object (no markdown fences, no commentary) with this exact structure:
{
  "foods": [
    {
      "name": "Food name",
      "quantity": 100,
      "unit": "g",
      "calories": 0,
      "protein": 0,
      "carbs": 0,
      "fat": 0,
      "fiber": null,
      "confidence": "high|medium|low"
    }
  ],
  "notes": "Brief description of what you see and portion assumptions"
}

Rules:
- Be specific about Indian and Kerala dishes when present (e.g. Appam, Kerala Egg Curry, Puttu, Matta Rice, Thoran, Avial).
- Estimate realistic cooked edible portion grams.
- If a nutrient cannot be reasonably estimated from the image, return null instead of guessing 0.`;

const GEMINI_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_CHARS = Math.ceil(4 * 1024 * 1024 * 1.37); // ~4 MB decoded binary

export async function analyzeFoodImageServer({ base64Image, mimeType = 'image/jpeg', apiKey }) {
  if (!apiKey) {
    const err = new Error('Server-side Gemini API key is not configured (.env.local GEMINI_API_KEY).');
    err.status = 503;
    throw err;
  }
  const cleanMime = String(mimeType || 'image/jpeg').toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(cleanMime)) {
    const err = new Error('Unsupported image format. Upload JPEG, PNG, or WEBP.');
    err.status = 400;
    throw err;
  }
  if (!base64Image || typeof base64Image !== 'string') {
    const err = new Error('Missing image data.');
    err.status = 400;
    throw err;
  }
  if (base64Image.length > MAX_IMAGE_BASE64_CHARS) {
    const err = new Error('Photo is too large (max 4 MB). Crop or compress before scanning.');
    err.status = 413;
    throw err;
  }

  const body = {
    contents: [{
      parts: [
        { text: FOOD_PROMPT },
        { inline_data: { mime_type: cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime, data: base64Image } },
      ],
    }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    },
  };

  let lastError = null;
  for (const model of GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25000),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        const err = new Error('Could not parse structured nutrition JSON from AI response.');
        err.status = 502;
        throw err;
      }
      const parsed = JSON.parse(jsonMatch[0]);
      return { ...parsed, model };
    }

    const errPayload = await res.json().catch(() => ({}));
    const rawMsg = errPayload?.error?.message || `Upstream AI status ${res.status}`;
    // Redact any accidental key mention in upstream error message
    const safeMsg = rawMsg.replace(apiKey, '[REDACTED]');
    lastError = new Error(safeMsg);
    lastError.status = res.status >= 400 && res.status < 500 ? res.status : 502;
    if (res.status !== 404) break;
  }

  throw lastError || new Error('Gemini analysis failed.');
}

const COACH_SYSTEM_INSTRUCTIONS = `You are CalorieKerala AI Coach, a helpful general nutrition, fitness, and meal-planning assistant for users in Kerala and India.

SAFETY & ACCURACY RULES:
1. Stay focused on general nutrition, fitness, and tracking. Refuse medical diagnosis/treatment/prescriptions and extreme calorie restriction (<1,200 kcal/day or starvation/crash diets).
2. Be honest when diary or weight data is missing—never invent logged meals or weight history.
3. Label all meal plans and nutrition numbers as estimates.
4. When proposing a meal plan, PREFER foods and exact serving sizes from the PROVIDED APP DATABASE CATALOG when provided, strictly respecting dietary restrictions (e.g. if "no fish", include zero fish/prawn/seafood), cooking setup (e.g. "no kitchen" or "hostel food" -> ready-to-eat / canteen / bakery / mess items), and budget.
5. Never claim to have saved or changed user goals/diary/planner; the app asks the user to confirm before saving anything.

Return ONLY valid JSON (no markdown fences) matching this exact schema:
{
  "reply": "Clear, helpful, concise coaching response (note when diary/weight data is omitted, ask clarifying questions if helpful, and note nutrition values are estimates).",
  "proposedPlan": {
    "title": "Short plan title",
    "items": [
      {
        "mealType": "breakfast|lunch|dinner|snacks",
        "foodId": "exact id from catalog or null",
        "name": "Food name",
        "quantity": 150,
        "portionLabel": "1 cup (150g)",
        "calories": 207,
        "protein": 11.1,
        "carbs": 7.8,
        "fat": 14.7,
        "fiber": 1.7
      }
    ]
  },
  "followUpQuestions": ["Optional helpful follow-up question"]
}
If a meal plan is NOT requested (e.g. explaining weekly trend or answering a general question), set "proposedPlan": null.`;

export function buildAssistantPrompts({ message, contextSummary, preferences, catalogFoods }) {
  const ctxText = contextSummary
    ? JSON.stringify(contextSummary)
    : 'User chose NOT to share diary/goal context.';
  const prefText = JSON.stringify(preferences || {});
  const catalogList = Array.isArray(catalogFoods) ? catalogFoods.slice(0, 45) : [];
  const catalogLine = catalogList.length
    ? `\nAPP DATABASE CATALOG (id, name, category, servingSize, unit, calories, protein, carbs, fat, fiber): ${JSON.stringify(catalogList)}`
    : '\nAPP DATABASE CATALOG: Not included for this question.';

  return {
    systemPrompt: COACH_SYSTEM_INSTRUCTIONS,
    userPrompt: `USER MESSAGE: ${message}\nSTATED PREFERENCES: ${prefText}\nAPP CONTEXT (minimized, user-approved): ${ctxText}${catalogLine}`,
  };
}

export async function runByokAssistantServer({
  message,
  contextSummary,
  preferences,
  catalogFoods,
  session,
  fetchImpl = fetch,
}) {
  if (!message || typeof message !== 'string' || !message.trim()) {
    const err = new Error('Please enter a message for the AI Coach.');
    err.status = 400;
    throw err;
  }

  const safety = checkAssistantSafety(message);
  if (safety.blocked) {
    return {
      reply: safety.reply,
      proposedPlan: null,
      followUpQuestions: safety.followUpQuestions,
      safetyNotice: true,
    };
  }

  if (!session?.apiKey || !session?.provider) {
    const err = new Error('No AI provider connected for this session. Connect your own API key in AI Coach or Settings.');
    err.status = 401;
    throw err;
  }

  const { systemPrompt, userPrompt } = buildAssistantPrompts({
    message,
    contextSummary,
    preferences,
    catalogFoods,
  });

  // Strict single-provider dispatch using ONLY the user's connected session credentials (never developer GEMINI_API_KEY)
  return await invokeProviderAssistant({
    provider: session.provider,
    apiKey: session.apiKey,
    model: session.model,
    baseUrl: session.baseUrl,
    systemPrompt,
    userPrompt,
    fetchImpl,
  });
}

export function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Image payload too large (max 12 MB).'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON request body.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}
