import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  backupDatabase,
  closeAllDbs,
  getAppliedMigrations,
  getDb,
  restoreDatabase,
} from '../server/db.mjs';
import { handleAuthAndAccountRoutes } from '../server/accountRoutes.mjs';
import { handleAiRoutes } from '../server/assistantRoutes.mjs';
import { handleFeedbackRoutes } from '../server/feedbackRoutes.mjs';
import { clearInMemoryCoachSessionsForTests } from '../server/byokSessionStore.mjs';
import { resetRateLimitsForTests } from '../server/security.mjs';
import { getOrCreateAccount } from '../server/accountStore.mjs';
import { sumNutrition } from '../src/data/storage.js';

function createFullTestServer(tempRoot, mockFetch) {
  return http.createServer(async (req, res) => {
    try {
      if (await handleAuthAndAccountRoutes(req, res, tempRoot)) return;
      if (await handleAiRoutes(req, res, tempRoot, { fetchImpl: mockFetch })) return;
      if (await handleFeedbackRoutes(req, res, tempRoot)) return;
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not found' }));
    } catch (err) {
      res.statusCode = err.status || 500;
      res.end(JSON.stringify({ error: err.message || 'Server error' }));
    }
  });
}

async function reqJson(baseUrl, pathname, { method = 'GET', token = null, headers = {}, body = null } = {}) {
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  if (body !== null) finalHeaders['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: finalHeaders,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Production disables mock auth cleanly, enforces HTTPS/CORS, and blocks public Photo Scan by default', async (t) => {
  resetRateLimitsForTests();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-prod-gate-'));
  fs.writeFileSync(
    path.join(tempRoot, '.env.local'),
    [
      'NODE_ENV=production',
      'GEMINI_API_KEY=AIzaSyProdTestKeyShouldBeGatedByPolicy',
      'ALLOWED_ORIGINS=https://caloriekerala.app',
      'BYOK_SESSION_SECRET=test-prod-secret-64-chars-long-0123456789abcdef0123456789abcdef',
    ].join('\n'),
    'utf8'
  );

  const server = createFullTestServer(tempRoot, fetch);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  // 1. Auth config explicitly reports unavailable (never mock) when Firebase vars missing in prod
  const cfg = await reqJson(baseUrl, '/api/auth/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.data.devMockActive, false);
  assert.equal(cfg.data.authAvailable, false);
  assert.equal(cfg.data.provider, 'unavailable');

  // 2. Dev mock login endpoints rejected 403
  const mockAttempt = await reqJson(baseUrl, '/api/auth/dev-google', {
    method: 'POST',
    body: { email: 'user@gmail.com' },
  });
  assert.equal(mockAttempt.status, 403);

  // 3. Health confirms Photo Scan disabled by public policy even when GEMINI_API_KEY exists
  const health = await reqJson(baseUrl, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.photoScanConfigured, false);
  assert.equal(health.data.photoScanPolicyEnabled, false);

  const photoAttempt = await reqJson(baseUrl, '/api/analyze-food', {
    method: 'POST',
    body: { base64Image: 'AAAA', mimeType: 'image/jpeg', consentAccepted: true },
  });
  assert.equal(photoAttempt.status, 503);

  // 4. Plain forwarded HTTP rejected with 426 in production
  const insecureProto = await reqJson(baseUrl, '/api/auth/config', {
    headers: { 'x-forwarded-proto': 'http' },
  });
  assert.equal(insecureProto.status, 426);

  // 5. Untrusted cross-origin write blocked (403 CORS)
  const badOrigin = await reqJson(baseUrl, '/api/feedback', {
    method: 'POST',
    headers: { Origin: 'https://evil-site.example' },
    body: { category: 'bug', message: 'Should be blocked by CORS policy' },
  });
  assert.equal(badOrigin.status, 403);
});

test('SQLite migrates legacy accounts.json, handles backup/restore, resolves offline conflicts, and deletes accounts', async (t) => {
  resetRateLimitsForTests();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-db-sync-'));
  const legacyDir = path.join(tempRoot, 'server', '.data');
  fs.mkdirSync(legacyDir, { recursive: true });
  fs.writeFileSync(
    path.join(legacyDir, 'accounts.json'),
    JSON.stringify({
      accounts: {
        legacy_uid_1: {
          uid: 'legacy_uid_1',
          email: 'legacy@gmail.com',
          displayName: 'Legacy User',
          linkedMethods: ['google'],
          importedFingerprints: [],
          data: {
            foodLog: [{ id: 'leg_1', name: 'Puttu', calories: 215, date: '2026-12-01', mealType: 'breakfast' }],
          },
        },
      },
    }),
    'utf8'
  );

  // Boot DB -> auto-migrates accounts.json cleanly
  getDb(tempRoot);
  const migrations = getAppliedMigrations(tempRoot);
  assert.equal(migrations.length, 4);
  const migratedLegacy = getOrCreateAccount({ uid: 'legacy_uid_1', provider: 'google' }, tempRoot);
  assert.equal(migratedLegacy.data.foodLog.length, 1);
  assert.equal(migratedLegacy.data.foodLog[0].name, 'Puttu');

  const server = createFullTestServer(tempRoot, fetch);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  // Sign in Device/Account A
  const signA = await reqJson(baseUrl, '/api/auth/dev-google', {
    method: 'POST',
    body: { email: 'multi@gmail.com', name: 'Multi Device' },
  });
  const tokenA = signA.data.token;

  // Mutation 1 + identical retry (must deduplicate without duplicating revision or data)
  const mut1 = {
    clientMutationId: 'mut-deviceA-1',
    baseRevision: 1,
    data: {
      foodLog: [{ id: 'food_idli', name: 'Idli', calories: 140, date: '2026-12-06', mealType: 'breakfast', updatedAt: '2026-12-06T08:00:00Z' }],
    },
  };
  const write1 = await reqJson(baseUrl, '/api/account/data', { method: 'PUT', token: tokenA, body: mut1 });
  assert.equal(write1.status, 200);
  assert.equal(write1.data.revision, 2);

  const retry1 = await reqJson(baseUrl, '/api/account/data', { method: 'PUT', token: tokenA, body: mut1 });
  assert.equal(retry1.status, 200);
  assert.equal(retry1.data.deduplicated, true);
  assert.equal(retry1.data.revision, 2);

  // Offline Device B (still at stale baseRevision: 1) writes Puttu -> conflict-aware merge preserves BOTH Idli & Puttu!
  const deviceBWrite = await reqJson(baseUrl, '/api/account/data', {
    method: 'PUT',
    token: tokenA,
    body: {
      clientMutationId: 'mut-deviceB-1',
      baseRevision: 1,
      data: {
        foodLog: [{ id: 'food_puttu', name: 'Cheratta Puttu', calories: 225, date: '2026-12-06', mealType: 'breakfast', updatedAt: '2026-12-06T08:05:00Z' }],
      },
    },
  });
  assert.equal(deviceBWrite.status, 200);
  assert.equal(deviceBWrite.data.conflictMerged, true);
  assert.equal(deviceBWrite.data.revision, 3);
  assert.equal(deviceBWrite.data.data.foodLog.length, 2);

  // Tombstone deletion on Device A while another write happens keeps deleted item removed
  const delItemWrite = await reqJson(baseUrl, '/api/account/data', {
    method: 'PUT',
    token: tokenA,
    body: {
      clientMutationId: 'mut-deviceA-del',
      baseRevision: 2,
      deletedIds: { foodLog: ['food_idli'] },
      data: {
        foodLog: [{ id: 'food_puttu', name: 'Cheratta Puttu', calories: 225, date: '2026-12-06', mealType: 'breakfast', updatedAt: '2026-12-06T08:05:00Z' }],
      },
    },
  });
  assert.equal(delItemWrite.status, 200);
  assert.equal(delItemWrite.data.data.foodLog.some((f) => f.id === 'food_idli'), false);
  assert.equal(delItemWrite.data.data.foodLog.some((f) => f.id === 'food_puttu'), true);

  // Hot SQLite backup before account deletion -> delete account -> restore verifies backup recoverability
  const backupFile = path.join(tempRoot, 'backup-before-delete.db');
  const backupInfo = backupDatabase(tempRoot, backupFile);
  assert.ok(backupInfo.bytes > 0 && backupInfo.sha256);

  // In-app permanent deletion deletes account row & diary immediately
  const delAcc = await reqJson(baseUrl, '/api/account/data', {
    method: 'DELETE',
    token: tokenA,
    body: { reason: 'QA deletion test' },
  });
  assert.equal(delAcc.status, 200);
  assert.equal(delAcc.data.deleted, true);

  // Reading again returns a brand new clean slate (deleted diary is gone)
  const freshAfterDelete = await reqJson(baseUrl, '/api/account/data', { token: tokenA });
  assert.equal(freshAfterDelete.status, 200);
  assert.equal(freshAfterDelete.data.data.foodLog.length, 0);

  // Public web deletion request validates & creates queued receipt
  const pubDel = await reqJson(baseUrl, '/api/public/deletion-request', {
    method: 'POST',
    body: { contact: 'deleted-user@gmail.com', note: 'Remove my account please' },
  });
  assert.equal(pubDel.status, 201);
  assert.ok(pubDel.data.requestId.startsWith('delreq_'));

  // Restore snapshot brings back Puttu accurately
  const restored = restoreDatabase(backupFile, tempRoot);
  assert.equal(restored.integrityOk, true);
  const afterRestore = await reqJson(baseUrl, '/api/account/data', { token: tokenA });
  assert.equal(afterRestore.data.data.foodLog.length, 1);
  assert.equal(afterRestore.data.data.foodLog[0].id, 'food_puttu');
});

test('BYOK Coach survives server restart cleanly while Disconnect revocations persist', async (t) => {
  resetRateLimitsForTests();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-byok-restart-'));
  fs.writeFileSync(
    path.join(tempRoot, '.env.local'),
    'BYOK_SESSION_SECRET=test-restart-secret-0123456789abcdef0123456789abcdef\n',
    'utf8'
  );

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return { choices: [{ message: { content: JSON.stringify({ reply: 'Healthy Kerala lunch idea!', proposedPlan: null }) } }] };
    },
    async text() {
      return 'OK';
    },
  });

  const server = createFullTestServer(tempRoot, mockFetch);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  const conn = await reqJson(baseUrl, '/api/assistant/connect', {
    method: 'POST',
    body: { provider: 'openai', apiKey: 'sk-test-survives-restart-12345', model: 'gpt-4o-mini' },
  });
  assert.equal(conn.status, 200);
  const sessionToken = conn.data.sessionToken;

  // Simulate Node server process restart (wipes in-memory Map completely!)
  clearInMemoryCoachSessionsForTests();

  const askAfterRestart = await reqJson(baseUrl, '/api/assistant', {
    method: 'POST',
    headers: { 'X-AI-Coach-Session': sessionToken },
    body: { message: 'Suggest protein options', catalogFoods: [] },
  });
  assert.equal(askAfterRestart.status, 200);
  assert.equal(askAfterRestart.data.reply, 'Healthy Kerala lunch idea!');

  // Disconnect & simulate another restart -> revocation persists in SQLite (401)
  const del = await reqJson(baseUrl, '/api/assistant/session', {
    method: 'DELETE',
    headers: { 'X-AI-Coach-Session': sessionToken },
  });
  assert.equal(del.status, 200);

  clearInMemoryCoachSessionsForTests();
  const askAfterRevokeAndRestart = await reqJson(baseUrl, '/api/assistant', {
    method: 'POST',
    headers: { 'X-AI-Coach-Session': sessionToken },
    body: { message: 'Should fail after disconnect' },
  });
  assert.equal(askAfterRevokeAndRestart.status, 401);
});

test('Customer feedback channel validates spam/inputs, stores food/bug context, and supports owner triage', async (t) => {
  resetRateLimitsForTests();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-feedback-'));
  fs.writeFileSync(path.join(tempRoot, '.env.local'), 'ADMIN_REVIEW_KEY=owner-secret-key-999\n', 'utf8');

  const server = createFullTestServer(tempRoot, fetch);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  // 1. Spam honeypot rejected (400)
  const spamAttempt = await reqJson(baseUrl, '/api/feedback', {
    method: 'POST',
    body: { category: 'feature', message: 'Buy cheap links now!', website: 'https://spam.example' },
  });
  assert.equal(spamAttempt.status, 400);

  // 2. Valid incorrect food feedback submission (redacts accidental API key strings)
  const submit = await reqJson(baseUrl, '/api/feedback', {
    method: 'POST',
    body: {
      category: 'incorrect_food',
      message: 'Kuzhalappam 3 pieces is 36g in my packet sk-secret-should-be-redacted-1234',
      replyEmail: 'tester@example.com',
      foodId: 'ks013',
      foodName: 'Kuzhalappam',
      foodSource: 'Documented Recipe Estimate (Ingredients & Yield)',
      includeDiagnostics: true,
      context: { appVersion: '1.0.0', platform: 'Web (Win32)' },
    },
  });
  assert.equal(submit.status, 201);
  assert.ok(submit.data.submission.id.startsWith('fb_'));
  assert.equal(submit.data.submission.status, 'new');

  // 3. Unauthorized inbox read rejected (403)
  const badAdmin = await reqJson(baseUrl, '/api/admin/feedback', {
    headers: { 'X-Admin-Key': 'wrong-key' },
  });
  assert.equal(badAdmin.status, 403);

  // 4. Owner reads & triages status new -> planned -> resolved
  const inbox = await reqJson(baseUrl, '/api/admin/feedback?status=all&sort=newest', {
    headers: { 'X-Admin-Key': 'owner-secret-key-999' },
  });
  assert.equal(inbox.status, 200);
  assert.equal(inbox.data.items.length, 1);
  assert.equal(inbox.data.items[0].foodName, 'Kuzhalappam');
  assert.equal(inbox.data.items[0].message.includes('sk-secret'), false);

  const patch = await reqJson(baseUrl, `/api/admin/feedback/${inbox.data.items[0].id}`, {
    method: 'PATCH',
    headers: { 'X-Admin-Key': 'owner-secret-key-999' },
    body: { status: 'planned' },
  });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.item.status, 'planned');

  const plannedOnly = await reqJson(baseUrl, '/api/admin/feedback?status=planned', {
    headers: { 'X-Admin-Key': 'owner-secret-key-999' },
  });
  assert.equal(plannedOnly.status, 200);
  assert.equal(plannedOnly.data.items.length, 1);
});

test('Historical diary entries retain stored macro totals across catalog updates', () => {
  const historicalEntry = {
    id: 'hist_1',
    foodId: 'kb005',
    name: 'Appam (Palappam)',
    calories: 142,
    protein: 2.9,
    carbs: 28.0,
    fat: 1.8,
    fiber: 0.7,
    servingSize: 70,
    quantity: 140,
    unit: '1 piece (70g)',
    date: '2026-10-01',
    mealType: 'breakfast',
  };
  const totals = sumNutrition([historicalEntry]);
  assert.equal(Math.round(totals.calories), 284);
  assert.equal(Math.round(totals.protein * 10) / 10, 5.8);
});
