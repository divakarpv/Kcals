import crypto from 'node:crypto';
import { readJsonBody } from './geminiHandler.mjs';
import {
  getFirebaseServerConfig,
  signDevSessionToken,
  verifyBearerToken,
} from './authVerifier.mjs';
import {
  deleteAccountCompletely,
  getOrCreateAccount,
  importLocalDataToAccount,
  linkVerifiedMethodOnAccount,
  recordPublicDeletionRequest,
  updateAccountData,
} from './accountStore.mjs';
import {
  applyCorsAndSecurityHeaders,
  enforceRateLimit,
  getSupportEmail,
  isHttpsEnforcedAndInvalid,
} from './security.mjs';

const devChallenges = new Map();

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function normalizePhone(countryCode, rawNumber) {
  const cc = String(countryCode || '+91').trim().replace(/[^\d+]/g, '');
  const prefix = cc.startsWith('+') ? cc : `+${cc}`;
  const digits = String(rawNumber || '').replace(/\D/g, '');
  return `${prefix}${digits}`;
}

export async function handleAuthAndAccountRoutes(req, res, rootDir = process.cwd()) {
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;

  if (
    !pathname.startsWith('/api/auth/') &&
    !pathname.startsWith('/api/account/') &&
    pathname !== '/api/account' &&
    !pathname.startsWith('/api/public/')
  ) {
    return false;
  }

  const { corsBlocked } = applyCorsAndSecurityHeaders(req, res, rootDir);
  if (corsBlocked) {
    sendJson(res, 403, { error: 'Origin not permitted by server CORS policy.' });
    return true;
  }
  if (isHttpsEnforcedAndInvalid(req, rootDir)) {
    sendJson(res, 426, { error: 'HTTPS is required for all account and authentication requests in production.' });
    return true;
  }

  // ── Auth Provider Config Status ───────────────────────────────────
  if (pathname === '/api/auth/config' && req.method === 'GET') {
    const cfg = getFirebaseServerConfig(rootDir);
    sendJson(res, 200, {
      provider: cfg.provider,
      firebaseConfigured: cfg.firebaseConfigured,
      missingVars: cfg.missingVars,
      devMockActive: cfg.devMockActive,
      authAvailable: cfg.authAvailable,
      production: cfg.production,
      enabledMethods: cfg.enabledMethods,
      unavailableReason: cfg.unavailableReason,
      supportEmail: getSupportEmail(rootDir),
    });
    return true;
  }

  // ── Public Web Account Deletion Request (Play Store & browser users) ──
  if (pathname === '/api/public/deletion-request' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'public_deletion', { max: 8, windowMs: 15 * 60_000 })) {
      return true;
    }
    try {
      const body = await readJsonBody(req, 32 * 1024);
      if (body.website && String(body.website).trim() !== '') {
        sendJson(res, 400, { error: 'Verification failed.' });
        return true;
      }
      const created = recordPublicDeletionRequest(
        { contact: body.contact, note: body.note, source: 'web-form' },
        rootDir
      );
      sendJson(res, 201, {
        ok: true,
        ...created,
        supportEmail: getSupportEmail(rootDir),
      });
    } catch (e) {
      sendJson(res, e.status || 400, { error: e.message || 'Could not submit deletion request.' });
    }
    return true;
  }

  // ── Dev Mock Google Sign-In (disabled in production or when Firebase active) ──
  if (pathname === '/api/auth/dev-google' && req.method === 'POST') {
    const cfg = getFirebaseServerConfig(rootDir);
    if (!cfg.devMockActive) {
      sendJson(res, 403, { error: 'Development mock sign-in is disabled in this environment.' });
      return true;
    }
    if (!enforceRateLimit(req, res, 'dev_auth', { max: 30, windowMs: 15 * 60_000 })) {
      return true;
    }
    const body = await readJsonBody(req, 32 * 1024);
    const email = String(body.email || 'user@gmail.com').trim().toLowerCase();
    const name = String(body.name || email.split('@')[0]).trim();
    if (!email.includes('@')) {
      sendJson(res, 400, { error: 'Enter a valid Google email for local dev preview.' });
      return true;
    }
    const uid = `dev_google_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 14)}`;
    const token = signDevSessionToken({ uid, email, name, provider: 'google' }, rootDir);
    const account = getOrCreateAccount({ uid, email, name, provider: 'google' }, rootDir);
    sendJson(res, 200, {
      token,
      user: {
        uid,
        email,
        name,
        provider: 'google',
        linkedMethods: account.linkedMethods,
        isDevMock: true,
      },
    });
    return true;
  }

  // ── Dev Mock Phone OTP Start ──────────────────────────────────────
  if (pathname === '/api/auth/dev-phone-start' && req.method === 'POST') {
    const cfg = getFirebaseServerConfig(rootDir);
    if (!cfg.devMockActive) {
      sendJson(res, 403, { error: 'Development mock SMS is disabled in this environment.' });
      return true;
    }
    if (!enforceRateLimit(req, res, 'dev_auth_otp', { max: 20, windowMs: 15 * 60_000 })) {
      return true;
    }
    const body = await readJsonBody(req, 16 * 1024);
    const phone = normalizePhone(body.countryCode || '+91', body.phoneNumber);
    const digitsOnly = phone.replace(/\D/g, '');

    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      sendJson(res, 400, { error: 'Enter a valid mobile number (e.g. 10 digits for +91 India).' });
      return true;
    }
    if (phone.endsWith('0000000000') || body.simulateFailure) {
      sendJson(res, 502, { error: 'SMS delivery failed for this number. Check the number or try again shortly.' });
      return true;
    }

    const challengeId = crypto.randomBytes(12).toString('hex');
    const code = '123456';
    const expiresAt = body.simulateExpired ? Date.now() - 1000 : Date.now() + 120 * 1000;
    devChallenges.set(challengeId, { phone, code, expiresAt });

    sendJson(res, 200, {
      challengeId,
      phone,
      cooldownSeconds: 30,
      expiresInSeconds: 120,
      devHintCode: code,
    });
    return true;
  }

  // ── Dev Mock Phone OTP Verify ─────────────────────────────────────
  if (pathname === '/api/auth/dev-phone-verify' && req.method === 'POST') {
    const cfg = getFirebaseServerConfig(rootDir);
    if (!cfg.devMockActive) {
      sendJson(res, 403, { error: 'Development mock SMS is disabled in this environment.' });
      return true;
    }
    if (!enforceRateLimit(req, res, 'dev_auth_verify', { max: 30, windowMs: 15 * 60_000 })) {
      return true;
    }
    const body = await readJsonBody(req, 16 * 1024);
    const challenge = devChallenges.get(body.challengeId);
    if (!challenge) {
      sendJson(res, 400, { error: 'Verification session not found. Please request a new code.' });
      return true;
    }
    if (Date.now() > challenge.expiresAt) {
      devChallenges.delete(body.challengeId);
      sendJson(res, 410, { error: 'Verification code has expired. Tap Resend code to get a fresh one.' });
      return true;
    }
    if (String(body.code || '').trim() !== challenge.code) {
      sendJson(res, 400, { error: 'Incorrect 6-digit verification code.' });
      return true;
    }
    devChallenges.delete(body.challengeId);

    if (body.linkToSignedInUser) {
      const auth = await verifyBearerToken(req, rootDir);
      const updated = linkVerifiedMethodOnAccount(auth.uid, { method: 'phone', phoneNumber: challenge.phone }, rootDir);
      sendJson(res, 200, {
        linked: true,
        user: {
          uid: updated.uid,
          email: updated.email,
          phoneNumber: updated.phoneNumber,
          name: updated.displayName,
          linkedMethods: updated.linkedMethods,
          isDevMock: true,
        },
      });
      return true;
    }

    const uid = `dev_phone_${crypto.createHash('sha256').update(challenge.phone).digest('hex').slice(0, 14)}`;
    const token = signDevSessionToken({ uid, phoneNumber: challenge.phone, name: challenge.phone, provider: 'phone' }, rootDir);
    const account = getOrCreateAccount({ uid, phoneNumber: challenge.phone, name: challenge.phone, provider: 'phone' }, rootDir);
    sendJson(res, 200, {
      token,
      user: {
        uid,
        phoneNumber: challenge.phone,
        email: account.email,
        name: account.displayName,
        provider: 'phone',
        linkedMethods: account.linkedMethods,
        isDevMock: true,
      },
    });
    return true;
  }

  // ── Protected Account Routes (Strict Backend Token Verification) ──
  try {
    const auth = await verifyBearerToken(req, rootDir);

    if (!enforceRateLimit(req, res, 'account_api', { actorKey: auth.uid, max: 120, windowMs: 60_000 })) {
      return true;
    }

    const queryUid = urlObj.searchParams.get('uid');
    if (queryUid && queryUid !== auth.uid) {
      sendJson(res, 403, { error: 'Forbidden: cannot access another user account.' });
      return true;
    }

    if (pathname === '/api/account/session' && req.method === 'GET') {
      const account = getOrCreateAccount(auth, rootDir);
      sendJson(res, 200, {
        user: {
          uid: account.uid,
          email: account.email,
          phoneNumber: account.phoneNumber,
          name: account.displayName,
          linkedMethods: account.linkedMethods,
          isDevMock: auth.isDevMock,
        },
        revision: account.revision,
      });
      return true;
    }

    if (pathname === '/api/account/data' && req.method === 'GET') {
      const account = getOrCreateAccount(auth, rootDir);
      sendJson(res, 200, {
        uid: account.uid,
        revision: account.revision,
        updatedAt: account.updatedAt,
        data: account.data,
      });
      return true;
    }

    if (pathname === '/api/account/data' && req.method === 'PUT') {
      const body = await readJsonBody(req, 2 * 1024 * 1024);
      if (body.targetUid && body.targetUid !== auth.uid) {
        sendJson(res, 403, { error: 'Forbidden: cannot modify another user account.' });
        return true;
      }
      if (!body.data || typeof body.data !== 'object') {
        sendJson(res, 400, { error: 'Invalid account data payload.' });
        return true;
      }
      const updated = updateAccountData(auth.uid, body.data, rootDir, {
        baseRevision: body.baseRevision ?? null,
        clientMutationId: body.clientMutationId || null,
        deletedIds: body.deletedIds || null,
      });
      sendJson(res, 200, {
        ok: true,
        uid: updated.uid,
        revision: updated.revision,
        deduplicated: Boolean(updated.deduplicated),
        conflictMerged: Boolean(updated.conflictMerged),
        updatedAt: updated.updatedAt,
        data: updated.data,
      });
      return true;
    }

    if ((pathname === '/api/account/data' || pathname === '/api/account') && req.method === 'DELETE') {
      let reason = '';
      try {
        const body = await readJsonBody(req, 16 * 1024);
        reason = body?.reason || '';
      } catch {
        reason = '';
      }
      const result = deleteAccountCompletely(auth.uid, { reason, source: 'in-app' }, rootDir);
      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    if (pathname === '/api/account/import' && req.method === 'POST') {
      const body = await readJsonBody(req, 2 * 1024 * 1024);
      if (body.targetUid && body.targetUid !== auth.uid) {
        sendJson(res, 403, { error: 'Forbidden: cannot import into another user account.' });
        return true;
      }
      const result = importLocalDataToAccount(auth.uid, body, rootDir);
      sendJson(res, 200, {
        ok: true,
        revision: result.account.revision,
        importedCount: result.importedCount,
        skippedDuplicates: result.skippedDuplicates,
        data: result.account.data,
      });
      return true;
    }

    if (pathname === '/api/account/link-method' && req.method === 'POST') {
      const body = await readJsonBody(req, 16 * 1024);
      if (!body.method || (body.method !== 'google' && body.method !== 'phone')) {
        sendJson(res, 400, { error: 'Specify link method: google or phone.' });
        return true;
      }
      const updated = linkVerifiedMethodOnAccount(
        auth.uid,
        {
          method: body.method,
          email: body.email || auth.email,
          phoneNumber: body.phoneNumber || auth.phoneNumber,
        },
        rootDir
      );
      sendJson(res, 200, {
        ok: true,
        user: {
          uid: updated.uid,
          email: updated.email,
          phoneNumber: updated.phoneNumber,
          name: updated.displayName,
          linkedMethods: updated.linkedMethods,
          isDevMock: auth.isDevMock,
        },
      });
      return true;
    }

    sendJson(res, 404, { error: 'Account route not found.' });
    return true;
  } catch (e) {
    sendJson(res, e.status || 401, { error: e.message || 'Unauthorized' });
    return true;
  }
}
