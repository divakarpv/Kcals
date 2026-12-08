import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { handleAuthAndAccountRoutes } from '../server/accountRoutes.mjs';
import { closeAllDbs } from '../server/db.mjs';

function createTestServer() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-auth-test-'));
  const server = http.createServer(async (req, res) => {
    try {
      const handled = await handleAuthAndAccountRoutes(req, res, tempRoot);
      if (!handled) {
        res.statusCode = 404;
        res.end('Not found');
      }
    } catch (err) {
      res.statusCode = 500;
      res.end(err.message);
    }
  });
  return { server, tempRoot };
}

async function reqJson(baseUrl, pathname, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Auth routes enforce 401/403 isolation, OTP failures, idempotent import, and verified linking', async (t) => {
  const { server, tempRoot } = createTestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeAllDbs();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  // 1. Unauthenticated request is rejected with 401
  const unauth = await reqJson(baseUrl, '/api/account/data');
  assert.equal(unauth.status, 401);

  // 2. Auth config explicitly shows dev mock mode when Firebase env vars are missing
  const cfg = await reqJson(baseUrl, '/api/auth/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.data.firebaseConfigured, false);
  assert.equal(cfg.data.devMockActive, true);

  // 3. Google sign-in creates isolated Account A and saves diary data
  const signA = await reqJson(baseUrl, '/api/auth/dev-google', {
    method: 'POST',
    body: { email: 'alice@gmail.com', name: 'Alice' },
  });
  assert.equal(signA.status, 200);
  const tokenA = signA.data.token;
  const uidA = signA.data.user.uid;
  assert.ok(tokenA && uidA);

  const putA = await reqJson(baseUrl, '/api/account/data', {
    method: 'PUT',
    token: tokenA,
    body: {
      data: {
        foodLog: [{ id: 'f1', name: 'Appam', calories: 110, date: '2026-12-05', mealType: 'breakfast' }],
        goals: { calories: 1800, protein: 120, carbs: 200, fat: 60, fiber: 30, goalType: 'fat_loss' },
      },
    },
  });
  assert.equal(putA.status, 200);

  // 4. Account B (Phone OTP +91) cannot read or write Account A data (403) and has empty isolated diary
  const smsFail = await reqJson(baseUrl, '/api/auth/dev-phone-start', {
    method: 'POST',
    body: { countryCode: '+91', phoneNumber: '0000000000' },
  });
  assert.equal(smsFail.status, 502);

  const expiredStart = await reqJson(baseUrl, '/api/auth/dev-phone-start', {
    method: 'POST',
    body: { countryCode: '+91', phoneNumber: '9876543210', simulateExpired: true },
  });
  assert.equal(expiredStart.status, 200);
  const expiredVerify = await reqJson(baseUrl, '/api/auth/dev-phone-verify', {
    method: 'POST',
    body: { challengeId: expiredStart.data.challengeId, code: '123456' },
  });
  assert.equal(expiredVerify.status, 410);

  const startB = await reqJson(baseUrl, '/api/auth/dev-phone-start', {
    method: 'POST',
    body: { countryCode: '+91', phoneNumber: '9876543210' },
  });
  assert.equal(startB.status, 200);
  assert.equal(startB.data.phone, '+919876543210');

  const wrongCode = await reqJson(baseUrl, '/api/auth/dev-phone-verify', {
    method: 'POST',
    body: { challengeId: startB.data.challengeId, code: '999999' },
  });
  assert.equal(wrongCode.status, 400);

  const verifyB = await reqJson(baseUrl, '/api/auth/dev-phone-verify', {
    method: 'POST',
    body: { challengeId: startB.data.challengeId, code: startB.data.devHintCode },
  });
  assert.equal(verifyB.status, 200);
  const tokenB = verifyB.data.token;
  assert.notEqual(verifyB.data.user.uid, uidA);

  const readB = await reqJson(baseUrl, '/api/account/data', { token: tokenB });
  assert.equal(readB.status, 200);
  assert.equal(readB.data.data.foodLog.length, 0);

  const crossRead = await reqJson(baseUrl, `/api/account/data?uid=${encodeURIComponent(uidA)}`, { token: tokenB });
  assert.equal(crossRead.status, 403);

  const crossWrite = await reqJson(baseUrl, '/api/account/data', {
    method: 'PUT',
    token: tokenB,
    body: { targetUid: uidA, data: { foodLog: [] } },
  });
  assert.equal(crossWrite.status, 403);

  // 5. Idempotent double-import prevents duplicates on repeated transfers
  const importPayload = {
    includeGoalsAndProfile: true,
    foodLog: [
      { id: 'loc1', name: 'Two Appams', calories: 220, quantity: 140, date: '2026-12-05', mealType: 'breakfast' },
      { id: 'loc2', name: 'Kerala Egg Curry', calories: 210, quantity: 180, date: '2026-12-05', mealType: 'breakfast' },
    ],
    weightLog: [{ id: 'w1', weight: 71.2, date: '2026-12-05' }],
  };
  const firstImport = await reqJson(baseUrl, '/api/account/import', {
    method: 'POST',
    token: tokenB,
    body: importPayload,
  });
  assert.equal(firstImport.status, 200);
  assert.equal(firstImport.data.importedCount, 4);
  assert.equal(firstImport.data.skippedDuplicates, 0);

  const secondImport = await reqJson(baseUrl, '/api/account/import', {
    method: 'POST',
    token: tokenB,
    body: importPayload,
  });
  assert.equal(secondImport.status, 200);
  assert.equal(secondImport.data.importedCount, 0);
  assert.equal(secondImport.data.skippedDuplicates, 4);
  assert.equal(secondImport.data.data.foodLog.length, 2);

  // 6. Verified linking initiated by signed-in user adds second method to same UID
  const linkStart = await reqJson(baseUrl, '/api/auth/dev-phone-start', {
    method: 'POST',
    body: { countryCode: '+91', phoneNumber: '9123456789' },
  });
  const linkVerify = await reqJson(baseUrl, '/api/auth/dev-phone-verify', {
    method: 'POST',
    token: tokenA,
    body: { challengeId: linkStart.data.challengeId, code: '123456', linkToSignedInUser: true },
  });
  assert.equal(linkVerify.status, 200);
  assert.equal(linkVerify.data.user.uid, uidA);
  assert.deepEqual(linkVerify.data.user.linkedMethods.sort(), ['google', 'phone']);
});
