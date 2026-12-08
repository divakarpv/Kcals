import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  invokeProviderAssistant,
  redactSecret,
  testProviderConnection,
  validateCompatibleBaseUrl,
} from '../server/aiProviders.mjs';
import { createCoachSession } from '../server/byokSessionStore.mjs';
import { handleAiRoutes } from '../server/assistantRoutes.mjs';
import { handleAuthAndAccountRoutes } from '../server/accountRoutes.mjs';
import { closeAllDbs } from '../server/db.mjs';
import { validateProposedPlan } from '../src/data/mealPlanValidation.js';

function makeJsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return data;
    },
    async text() {
      return typeof data === 'string' ? data : JSON.stringify(data);
    },
  };
}

test('Adapters route built-in & allowlisted providers cleanly, normalize plans/text, and never forward on failure', async () => {
  const calls = [];

  // 1. Gemini structured meal plan + header key (never query string!)
  const geminiPlanFetch = async (url, init) => {
    calls.push({ url, init });
    return makeJsonResponse(200, {
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              reply: 'Here is a high-protein Kerala estimate.',
              proposedPlan: {
                title: 'Kerala Protein Day',
                items: [
                  { mealType: 'breakfast', foodId: 'kb005', name: 'Appam (Palappam)', quantity: 140, portionLabel: '2 appams (140g)', calories: 284, protein: 5.8, carbs: 56, fat: 3.6, fiber: 1.5 },
                ],
              },
              followUpQuestions: ['Want dinner options too?'],
            }),
          }],
        },
      }],
    });
  };

  const gemRes = await invokeProviderAssistant({
    provider: 'gemini',
    apiKey: 'AIzaSyFakeTestGeminiKey12345',
    model: 'gemini-2.5-flash',
    systemPrompt: 'sys',
    userPrompt: 'usr',
    fetchImpl: geminiPlanFetch,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'AIzaSyFakeTestGeminiKey12345');
  assert.equal(calls[0].url.includes('AIza'), false);
  assert.equal(gemRes.reply, 'Here is a high-protein Kerala estimate.');
  assert.equal(gemRes.proposedPlan.items.length, 1);

  // 2. OpenAI plain text-only model reply stays readable with proposedPlan = null
  calls.length = 0;
  const openAiRes = await invokeProviderAssistant({
    provider: 'openai',
    apiKey: 'sk-test-openai-key-99999',
    model: 'gpt-4o-mini',
    systemPrompt: 'sys',
    userPrompt: 'Explain weekly trend',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return makeJsonResponse(200, {
        choices: [{ message: { content: 'Your 7-day average is steady around 1,850 kcal.' } }],
      });
    },
  });
  assert.equal(calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(openAiRes.reply, 'Your 7-day average is steady around 1,850 kcal.');
  assert.equal(openAiRes.proposedPlan, null);

  // 3. Anthropic malformed proposedPlan omits save UI cleanly while preserving reply
  calls.length = 0;
  const anthRes = await invokeProviderAssistant({
    provider: 'anthropic',
    apiKey: 'sk-ant-test-key-88888',
    model: 'claude-3-5-haiku-latest',
    systemPrompt: 'sys',
    userPrompt: 'Plan meals',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return makeJsonResponse(200, {
        content: [{
          type: 'text',
          text: JSON.stringify({
            reply: 'Try puttu and kadala curry.',
            proposedPlan: { title: 'Broken', items: [{ mealType: 'brunch', name: 'Puttu', quantity: -10, calories: 200 }] },
          }),
        }],
      });
    },
  });
  assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(anthRes.reply, 'Try puttu and kadala curry.');
  assert.equal(anthRes.proposedPlan, null);
  assert.ok(anthRes.planValidationNote);

  // 4. OpenAI-compatible (Groq allowlisted) works cleanly
  calls.length = 0;
  const compatTest = await testProviderConnection({
    provider: 'openai_compatible',
    apiKey: 'gsk_test_groq_key_77777',
    model: 'llama-3.3-70b-versatile',
    baseUrl: 'https://api.groq.com/openai/v1',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return makeJsonResponse(200, { choices: [{ message: { content: 'OK' } }] });
    },
  });
  assert.equal(compatTest.ok, true);
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions');

  // 5. Error normalization + raw key redaction + ZERO fallback/retry to other providers
  calls.length = 0;
  await assert.rejects(
    () => invokeProviderAssistant({
      provider: 'gemini',
      apiKey: 'AIzaSyInvalidGeminiFormatTest',
      model: 'gemini-2.5-flash',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: async (url) => {
        calls.push(url);
        return makeJsonResponse(400, { error: { message: 'API key not valid. Please pass a valid API key.' } });
      },
    }),
    (err) => err.status === 401 && err.errorCode === 'INVALID_KEY'
  );
  assert.equal(calls.length, 1);

  calls.length = 0;
  const badKey = 'sk-secret-key-should-never-leak';
  await assert.rejects(
    () => invokeProviderAssistant({
      provider: 'openai',
      apiKey: badKey,
      model: 'gpt-4o-mini',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: async (url) => {
        calls.push(url);
        return makeJsonResponse(401, { error: { message: `Incorrect API key provided: ${badKey}` } });
      },
    }),
    (err) => err.status === 401 && !err.message.includes(badKey)
  );
  assert.equal(calls.length, 1);

  calls.length = 0;
  await assert.rejects(
    () => invokeProviderAssistant({
      provider: 'openai_compatible',
      apiKey: 'gsk_test_quota_key_1234',
      model: 'missing-model-xyz',
      baseUrl: 'https://api.groq.com/openai/v1',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: async (url) => {
        calls.push(url);
        return makeJsonResponse(404, { error: { message: 'The model `missing-model-xyz` does not exist' } });
      },
    }),
    (err) => err.status === 404
  );
  assert.equal(calls.length, 1);

  calls.length = 0;
  await assert.rejects(
    () => invokeProviderAssistant({
      provider: 'anthropic',
      apiKey: 'sk-ant-quota-key-1234',
      model: 'claude-3-5-haiku-latest',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fetchImpl: async (url) => {
        calls.push(url);
        return makeJsonResponse(429, { error: { message: 'Your credit balance is too low (quota exceeded)' } });
      },
    }),
    (err) => err.status === 429 && /consumer chat subscriptions/i.test(err.message)
  );
  assert.equal(calls.length, 1);
});

test('Allowlist blocks SSRF / localhost / arbitrary URLs and validates meal plans strictly', () => {
  for (const badUrl of [
    'http://api.groq.com/openai/v1',
    'http://localhost:8787/v1',
    'https://127.0.0.1/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://192.168.1.10/v1',
    'https://arbitrary.attacker.example/v1',
  ]) {
    assert.throws(() => validateCompatibleBaseUrl(badUrl), /allowlist|HTTPS/i);
  }

  assert.equal(validateCompatibleBaseUrl('https://api.groq.com/openai/v1/'), 'https://api.groq.com/openai/v1');
  assert.equal(validateProposedPlan({ title: 'Empty', items: [] }).valid, false);
  assert.equal(validateProposedPlan({ title: 'Bad qty', items: [{ mealType: 'lunch', name: 'Rice', quantity: 0, calories: 200 }] }).valid, false);
  assert.equal(redactSecret('Failed with key AIzaSyAbCdEfGhIjKlMnOpQrStUvWx', ''), 'Failed with key [REDACTED]');
});

test('HTTP routes enforce BYOK-only (no dev fallback), no key leaks, account isolation, model switch, disconnect, and expiry', async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-byok-http-'));
  // Even if server has a developer GEMINI_API_KEY in .env.local, AI Coach MUST NEVER fall back to it!
  fs.writeFileSync(path.join(tempRoot, '.env.local'), 'GEMINI_API_KEY=AIzaSyDevServerKeyMustNotBeUsedByCoach\n', 'utf8');

  const upstreamCalls = [];
  const mockFetch = async (url, init) => {
    upstreamCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    if (url.includes('generativelanguage.googleapis.com')) {
      assert.notEqual(init.headers['x-goog-api-key'], 'AIzaSyDevServerKeyMustNotBeUsedByCoach');
      return makeJsonResponse(200, {
        candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: 'Coach via user key', proposedPlan: null }) }] } }],
      });
    }
    return makeJsonResponse(200, {
      choices: [{ message: { content: JSON.stringify({ reply: 'Coach via OpenAI user key', proposedPlan: null }) } }],
    });
  };

  const server = http.createServer(async (req, res) => {
    if (await handleAuthAndAccountRoutes(req, res, tempRoot)) return;
    if (await handleAiRoutes(req, res, tempRoot, { fetchImpl: mockFetch })) return;
    res.statusCode = 404;
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  // 1. Calling /api/assistant without BYOK session MUST fail 401 and NEVER use developer key
  const noSession = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Plan my meals' }),
  });
  assert.equal(noSession.status, 401);
  assert.equal(upstreamCalls.length, 0);

  // 2. Sign in Account A and Account B cleanly
  const signA = await (await fetch(`${baseUrl}/api/auth/dev-google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@example.com' }),
  })).json();
  const signB = await (await fetch(`${baseUrl}/api/auth/dev-google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bob@example.com' }),
  })).json();

  // 3. Connect Gemini for Account A; verify raw key never appears in HTTP JSON response
  const rawUserKey = 'AIzaSyUserPersonalGeminiKey987654';
  const connectRes = await fetch(`${baseUrl}/api/assistant/connect`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signA.token}`,
    },
    body: JSON.stringify({ provider: 'gemini', apiKey: rawUserKey, model: 'gemini-2.5-flash' }),
  });
  assert.equal(connectRes.status, 200);
  const connectText = await connectRes.text();
  assert.equal(connectText.includes(rawUserKey), false);
  const connected = JSON.parse(connectText);
  assert.equal(connected.keyHint, '••••7654');

  // 4. Account B cannot use or delete Account A's coach session token (403)
  const stealTry = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signB.token}`,
      'X-AI-Coach-Session': connected.sessionToken,
    },
    body: JSON.stringify({ message: 'Hello' }),
  });
  assert.equal(stealTry.status, 403);

  // 5. Switch model + replace key on Account A via PATCH
  const newUserKey = 'AIzaSyUserRotatedGeminiKey111111';
  const patchRes = await fetch(`${baseUrl}/api/assistant/session`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signA.token}`,
      'X-AI-Coach-Session': connected.sessionToken,
    },
    body: JSON.stringify({ model: 'gemini-2.5-pro', apiKey: newUserKey }),
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.model, 'gemini-2.5-pro');
  assert.equal(patched.keyHint, '••••1111');

  // 6. Account A calls /api/assistant and uses rotated key & updated model
  const askRes = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signA.token}`,
      'X-AI-Coach-Session': connected.sessionToken,
    },
    body: JSON.stringify({ message: 'Plan my lunch', contextSummary: null, catalogFoods: [] }),
  });
  assert.equal(askRes.status, 200);
  assert.ok(upstreamCalls.at(-1).url.includes('gemini-2.5-pro'));
  assert.equal(upstreamCalls.at(-1).headers['x-goog-api-key'], newUserKey);

  // 7. Disconnect wipes session cleanly -> next call fails 401
  const delRes = await fetch(`${baseUrl}/api/assistant/session`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${signA.token}`,
      'X-AI-Coach-Session': connected.sessionToken,
    },
  });
  assert.equal(delRes.status, 200);
  const afterDel = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signA.token}`,
      'X-AI-Coach-Session': connected.sessionToken,
    },
    body: JSON.stringify({ message: 'Hello?' }),
  });
  assert.equal(afterDel.status, 401);

  // 8. Expiry removes session automatically
  const shortSess = createCoachSession({
    provider: 'openai',
    apiKey: 'sk-short-expiry-test-key',
    model: 'gpt-4o-mini',
    ownerUid: signB.user.uid,
    ttlMs: 15,
  });
  await new Promise((r) => setTimeout(r, 30));
  const expiredCall = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signB.token}`,
      'X-AI-Coach-Session': shortSess.sessionToken,
    },
    body: JSON.stringify({ message: 'Still there?' }),
  });
  assert.equal(expiredCall.status, 401);
});
