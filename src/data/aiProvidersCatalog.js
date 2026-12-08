// Shared BYOK AI provider metadata, allowlisted endpoints, and intent scoping helpers

export const BYOK_PROVIDERS = {
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    endpointLabel: 'https://generativelanguage.googleapis.com/v1beta',
    needsBaseUrl: false,
    keyPlaceholder: 'AIza...',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Recommended)' },
      { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    endpointLabel: 'https://api.openai.com/v1/chat/completions',
    needsBaseUrl: false,
    keyPlaceholder: 'sk-...',
    defaultModel: 'gpt-4o-mini',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini (Recommended)' },
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
    ],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    endpointLabel: 'https://api.anthropic.com/v1/messages',
    needsBaseUrl: false,
    keyPlaceholder: 'sk-ant-...',
    defaultModel: 'claude-3-5-haiku-latest',
    models: [
      { id: 'claude-3-5-haiku-latest', label: 'claude-3-5-haiku-latest (Recommended)' },
      { id: 'claude-3-7-sonnet-latest', label: 'claude-3-7-sonnet-latest' },
      { id: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4-20250514' },
    ],
  },
  openai_compatible: {
    id: 'openai_compatible',
    label: 'OpenAI-compatible',
    endpointLabel: 'Allowlisted HTTPS endpoints only',
    needsBaseUrl: true,
    keyPlaceholder: 'gsk_... or sk-or-...',
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile (Groq)' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini (OpenRouter)' },
      { id: 'mistral-small-latest', label: 'mistral-small-latest (Mistral)' },
      { id: 'deepseek-chat', label: 'deepseek-chat (DeepSeek)' },
    ],
  },
};

export const BYOK_PROVIDER_LIST = Object.values(BYOK_PROVIDERS);

// Explicit HTTPS allowlist for OpenAI-compatible hosts until SSRF/private-network & redirect filtering covers arbitrary URLs.
export const COMPATIBLE_BASE_URL_ALLOWLIST = [
  { label: 'Groq (api.groq.com)', url: 'https://api.groq.com/openai/v1' },
  { label: 'OpenRouter (openrouter.ai)', url: 'https://openrouter.ai/api/v1' },
  { label: 'Together AI (api.together.xyz)', url: 'https://api.together.xyz/v1' },
  { label: 'Fireworks AI (api.fireworks.ai)', url: 'https://api.fireworks.ai/inference/v1' },
  { label: 'Mistral AI (api.mistral.ai)', url: 'https://api.mistral.ai/v1' },
  { label: 'DeepSeek (api.deepseek.com)', url: 'https://api.deepseek.com/v1' },
];

export const ALLOWLISTED_COMPATIBLE_SET = new Set(
  COMPATIBLE_BASE_URL_ALLOWLIST.map((item) => item.url)
);

/**
 * Classify user prompt intent so only relevant minimized context & catalog items are sent.
 */
export function classifyAssistantIntent(message = '') {
  const lower = String(message).toLowerCase();
  const wantsPlan = /\b(plan|meal|menu|breakfast|lunch|dinner|snack|protein goal|hit my protein|what should i eat|suggest foods|kerala)\b/i.test(lower);
  const wantsTrend = /\b(trend|week|weekly|weight|progress|average|maintenance|adaptive)\b/i.test(lower);

  if (wantsTrend && !wantsPlan) return 'trend';
  if (wantsPlan && !wantsTrend) return 'meal_plan';
  return 'general';
}
