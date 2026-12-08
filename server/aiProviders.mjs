import {
  ALLOWLISTED_COMPATIBLE_SET,
  BYOK_PROVIDERS,
} from '../src/data/aiProvidersCatalog.js';
import { validateProposedPlan } from '../src/data/mealPlanValidation.js';

const MODEL_ID_REGEX = /^[A-Za-z0-9._:/-]{2,120}$/;

export function redactSecret(text = '', apiKey = '') {
  let safe = String(text || '');
  if (apiKey) {
    safe = safe.split(apiKey).join('[REDACTED]');
  }
  return safe
    .replace(/AIza[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/sk-(?:ant-|proj-|or-v1-)?[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/gsk_[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/Bearer\s+[0-9A-Za-z._-]{12,}/gi, 'Bearer [REDACTED]');
}

export function validateCompatibleBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw Object.assign(new Error('Select an allowlisted HTTPS base URL for OpenAI-compatible mode.'), { status: 400 });
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw Object.assign(new Error('Invalid base URL format.'), { status: 400 });
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw Object.assign(new Error('Only clean HTTPS allowlisted base URLs are permitted.'), { status: 400 });
  }
  const normalized = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  if (!ALLOWLISTED_COMPATIBLE_SET.has(normalized)) {
    throw Object.assign(
      new Error('Custom base URL is not in the supported HTTPS allowlist. Arbitrary URLs are disabled for security.'),
      { status: 400 }
    );
  }
  return normalized;
}

export function validateProviderConfig({ provider, apiKey, model, baseUrl }) {
  const providerMeta = BYOK_PROVIDERS[provider];
  if (!providerMeta) {
    throw Object.assign(new Error('Unsupported AI provider. Choose Gemini, OpenAI, Anthropic, or OpenAI-compatible.'), { status: 400 });
  }

  const cleanKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (cleanKey.length < 8 || cleanKey.length > 400 || /\s/.test(cleanKey)) {
    throw Object.assign(new Error(`Enter a valid ${providerMeta.label} API key.`), { status: 400 });
  }

  const cleanModel = String(model || providerMeta.defaultModel || '').trim();
  if (!MODEL_ID_REGEX.test(cleanModel)) {
    throw Object.assign(new Error('Enter a valid model identifier.'), { status: 400 });
  }

  let resolvedBaseUrl = null;
  if (provider === 'openai_compatible') {
    resolvedBaseUrl = validateCompatibleBaseUrl(baseUrl);
  }

  return {
    provider,
    providerLabel: providerMeta.label,
    apiKey: cleanKey,
    model: cleanModel,
    baseUrl: resolvedBaseUrl,
  };
}

function mapUpstreamError({ providerLabel, model, status, errPayload, rawText, apiKey }) {
  const upstreamMsg =
    errPayload?.error?.message ||
    errPayload?.message ||
    (typeof rawText === 'string' && rawText.trim() ? rawText.trim().slice(0, 220) : '') ||
    `HTTP ${status}`;
  const lower = upstreamMsg.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication')
  ) {
    return Object.assign(
      new Error(`Invalid or unauthorized API key for ${providerLabel}. Double-check your key and API account access.`),
      { status: 401, errorCode: 'INVALID_KEY' }
    );
  }

  if (
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('insufficient_quota') ||
    lower.includes('credit balance')
  ) {
    return Object.assign(
      new Error(`Quota or rate limit exceeded on your ${providerLabel} API account. Check your API billing/credits (consumer chat subscriptions do not include API usage).`),
      { status: 429, errorCode: 'QUOTA_EXCEEDED' }
    );
  }

  if (
    status === 404 ||
    lower.includes('model_not_found') ||
    lower.includes('does not exist') ||
    (lower.includes('model') && (lower.includes('not found') || lower.includes('not supported') || lower.includes('unavailable')))
  ) {
    return Object.assign(
      new Error(`Model "${model}" is unavailable or unsupported on ${providerLabel}. Try selecting another model.`),
      { status: 404, errorCode: 'UNAVAILABLE_MODEL' }
    );
  }

  const safeMsg = redactSecret(upstreamMsg, apiKey);
  return Object.assign(
    new Error(`${providerLabel} error: ${safeMsg}`),
    { status: status >= 400 && status < 500 ? status : 502, errorCode: 'PROVIDER_ERROR' }
  );
}

function buildEndpointAndRequest({ provider, apiKey, model, baseUrl, systemPrompt, userPrompt, jsonMode, maxTokens }) {
  if (provider === 'gemini') {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: maxTokens || 2048,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    return {
      endpoint,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body,
      extractText: (data) => data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '',
    };
  }

  if (provider === 'openai' || provider === 'openai_compatible') {
    const root = provider === 'openai' ? 'https://api.openai.com/v1' : validateCompatibleBaseUrl(baseUrl);
    const endpoint = `${root}/chat/completions`;
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });
    const body = {
      model,
      temperature: 0.2,
      max_tokens: maxTokens || 2048,
      messages,
      ...(provider === 'openai' && jsonMode ? { response_format: { type: 'json_object' } } : {}),
    };
    return {
      endpoint,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body,
      extractText: (data) => {
        const content = data?.choices?.[0]?.message?.content;
        if (Array.isArray(content)) {
          return content.map((c) => c?.text || '').join('');
        }
        return typeof content === 'string' ? content : '';
      },
    };
  }

  if (provider === 'anthropic') {
    const endpoint = 'https://api.anthropic.com/v1/messages';
    const body = {
      model,
      max_tokens: maxTokens || 2048,
      temperature: 0.2,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: [{ role: 'user', content: userPrompt }],
    };
    return {
      endpoint,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body,
      extractText: (data) => {
        if (!Array.isArray(data?.content)) return '';
        return data.content.filter((b) => b?.type === 'text').map((b) => b.text || '').join('');
      },
    };
  }

  throw Object.assign(new Error('Unsupported provider.'), { status: 400 });
}

export function normalizeCoachTextOutput(rawText, { provider, model }) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    throw Object.assign(new Error('AI provider returned an empty response.'), { status: 502 });
  }

  let parsed = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        parsed = null;
      }
    }
  }

  // If the model returned structured JSON, validate proposedPlan strictly before allowing planner save UI
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const reply = typeof parsed.reply === 'string' && parsed.reply.trim()
      ? parsed.reply.trim()
      : null;

    if (!reply && trimmed.startsWith('{')) {
      throw Object.assign(new Error('AI provider returned incomplete JSON without a readable reply.'), { status: 502 });
    }

    let validatedPlan = null;
    let planValidationNote = null;
    if (parsed.proposedPlan !== null && parsed.proposedPlan !== undefined) {
      const check = validateProposedPlan(parsed.proposedPlan);
      if (check.valid) {
        validatedPlan = check.plan;
      } else {
        planValidationNote = 'Model returned an incomplete meal plan structure; showing the text reply without planner save controls.';
      }
    }

    const followUpQuestions = Array.isArray(parsed.followUpQuestions)
      ? parsed.followUpQuestions.filter((q) => typeof q === 'string' && q.trim()).slice(0, 3)
      : [];

    return {
      reply: reply || trimmed,
      proposedPlan: validatedPlan,
      planValidationNote,
      followUpQuestions,
      provider,
      model,
    };
  }

  // Model only returned plain text — keep reply readable, omit plan save controls
  return {
    reply: trimmed,
    proposedPlan: null,
    planValidationNote: null,
    followUpQuestions: [],
    provider,
    model,
  };
}

async function callSingleProvider({
  provider,
  apiKey,
  model,
  baseUrl,
  systemPrompt,
  userPrompt,
  jsonMode = false,
  maxTokens = 2048,
  fetchImpl = fetch,
}) {
  const clean = validateProviderConfig({ provider, apiKey, model, baseUrl });
  const reqSpec = buildEndpointAndRequest({
    ...clean,
    systemPrompt,
    userPrompt,
    jsonMode,
    maxTokens,
  });

  let res;
  try {
    res = await fetchImpl(reqSpec.endpoint, {
      method: 'POST',
      headers: reqSpec.headers,
      body: JSON.stringify(reqSpec.body),
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
    });
  } catch (err) {
    const safeMsg = redactSecret(err?.message || 'Network or redirect error reaching AI provider.', clean.apiKey);
    throw Object.assign(new Error(`Could not connect to ${clean.providerLabel}: ${safeMsg}`), { status: 502 });
  }

  if (!res.ok) {
    const rawBody = await res.text().catch(() => '');
    let errPayload = null;
    try {
      errPayload = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      errPayload = null;
    }
    throw mapUpstreamError({
      providerLabel: clean.providerLabel,
      model: clean.model,
      status: res.status,
      errPayload,
      rawText: rawBody,
      apiKey: clean.apiKey,
    });
  }

  const data = await res.json().catch(() => null);
  const text = reqSpec.extractText(data);
  return {
    text,
    provider: clean.provider,
    providerLabel: clean.providerLabel,
    model: clean.model,
    endpoint: reqSpec.endpoint,
  };
}

export async function testProviderConnection({ provider, apiKey, model, baseUrl, fetchImpl = fetch }) {
  const out = await callSingleProvider({
    provider,
    apiKey,
    model,
    baseUrl,
    systemPrompt: 'You are checking API connectivity. Reply briefly.',
    userPrompt: 'Reply with OK.',
    jsonMode: false,
    maxTokens: 24,
    fetchImpl,
  });

  return {
    ok: true,
    provider: out.provider,
    providerLabel: out.providerLabel,
    model: out.model,
    sample: out.text.trim().slice(0, 40) || 'OK',
  };
}

export async function invokeProviderAssistant({
  provider,
  apiKey,
  model,
  baseUrl,
  systemPrompt,
  userPrompt,
  fetchImpl = fetch,
}) {
  const out = await callSingleProvider({
    provider,
    apiKey,
    model,
    baseUrl,
    systemPrompt,
    userPrompt,
    jsonMode: true,
    maxTokens: 2500,
    fetchImpl,
  });

  return normalizeCoachTextOutput(out.text, { provider: out.provider, model: out.model });
}
