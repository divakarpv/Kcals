import {
  analyzeFoodImageServer,
  readJsonBody,
  resolveServerGeminiKey,
  runByokAssistantServer,
} from './geminiHandler.mjs';
import { testProviderConnection } from './aiProviders.mjs';
import {
  createCoachSession,
  deleteCoachSession,
  getCoachSession,
  toSafeSessionMetadata,
  updateCoachSession,
} from './byokSessionStore.mjs';
import { verifyBearerToken, getFirebaseServerConfig } from './authVerifier.mjs';
import { getAppliedMigrations, getDb, verifyDatabaseIntegrity } from './db.mjs';
import {
  applyCorsAndSecurityHeaders,
  enforceRateLimit,
  getClientIpHash,
  getPhotoScanDailyCap,
  getSupportEmail,
  isHttpsEnforcedAndInvalid,
  isProductionEnv,
  isPublicPhotoScanEnabled,
  readEnvValue,
} from './security.mjs';

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function resolveOwnerUid(req, rootDir) {
  const authHeader = req.headers?.authorization || '';
  if (!authHeader) return 'guest';
  const verified = await verifyBearerToken(req, rootDir);
  return verified.uid;
}

function getCoachTokenFromHeader(req) {
  const val = req.headers?.['x-ai-coach-session'];
  return typeof val === 'string' ? val.trim() : '';
}

function consumePhotoScanQuota(actorKey, rootDir) {
  const db = getDb(rootDir);
  const dailyCap = getPhotoScanDailyCap(rootDir);
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT scan_count FROM photo_scan_usage WHERE usage_date = ? AND actor_key = ?')
    .get(today, actorKey);
  const count = Number(existing?.scan_count || 0);
  if (count >= dailyCap) {
    throw Object.assign(
      new Error(`Daily Photo Scan limit (${dailyCap}/day) reached. Use Search, Barcode, or Manual Entry instead.`),
      { status: 429 }
    );
  }
  db.prepare(`
    INSERT INTO photo_scan_usage (usage_date, actor_key, scan_count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(usage_date, actor_key) DO UPDATE SET
      scan_count = scan_count + 1,
      updated_at = excluded.updated_at
  `).run(today, actorKey, now);

  return { used: count + 1, dailyCap, remaining: Math.max(0, dailyCap - (count + 1)) };
}

export async function handleAiRoutes(req, res, rootDir = process.cwd(), { fetchImpl = fetch } = {}) {
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;

  if (
    pathname !== '/api/health' &&
    pathname !== '/api/analyze-food' &&
    pathname !== '/api/assistant' &&
    !pathname.startsWith('/api/assistant/')
  ) {
    return false;
  }

  const { corsBlocked } = applyCorsAndSecurityHeaders(req, res, rootDir);
  if (corsBlocked) {
    sendJson(res, 403, { error: 'Origin not permitted by server CORS policy.' });
    return true;
  }
  if (pathname !== '/api/health' && isHttpsEnforcedAndInvalid(req, rootDir)) {
    sendJson(res, 426, { error: 'HTTPS is required in production.' });
    return true;
  }

  // Health & readiness probe (safe public diagnostics — zero secrets, zero user data)
  if (pathname === '/api/health' && req.method === 'GET') {
    const apiKey = resolveServerGeminiKey(rootDir);
    const photoScanPolicyEnabled = isPublicPhotoScanEnabled(rootDir);
    const photoScanActive = Boolean(apiKey && photoScanPolicyEnabled);
    const authCfg = getFirebaseServerConfig(rootDir);
    let dbHealthy = false;
    let migrationCount = 0;
    try {
      dbHealthy = verifyDatabaseIntegrity(rootDir);
      migrationCount = getAppliedMigrations(rootDir).length;
    } catch {
      dbHealthy = false;
    }

    sendJson(res, dbHealthy ? 200 : 503, {
      ok: dbHealthy,
      version: readEnvValue('npm_package_version', rootDir) || '1.0.0',
      environment: isProductionEnv(rootDir) ? 'production' : 'development',
      dbOk: dbHealthy,
      migrations: migrationCount,
      authProvider: authCfg.provider,
      authAvailable: authCfg.authAvailable,
      aiConfigured: photoScanActive,
      photoScanConfigured: photoScanActive,
      photoScanPolicyEnabled,
      photoScanDisabledReason: !photoScanPolicyEnabled
        ? 'Photo Scan is disabled on public deployments until upload limits and spending controls are approved.'
        : !apiKey
          ? 'Server GEMINI_API_KEY is not configured.'
          : null,
      coachMode: 'byok-sealed-session',
      supportEmail: getSupportEmail(rootDir),
    });
    return true;
  }

  // Photo Scan stays strictly on developer Gemini key, disabled on public prod unless explicitly approved
  if (pathname === '/api/analyze-food' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'photo_scan', { max: 10, windowMs: 15 * 60_000 })) {
      return true;
    }
    try {
      if (!isPublicPhotoScanEnabled(rootDir)) {
        sendJson(res, 503, {
          error: 'Photo Scan is disabled on this public deployment to protect costs. Please use Search, Barcode, or Manual Entry.',
          disabledByPolicy: true,
        });
        return true;
      }

      const body = await readJsonBody(req, 5 * 1024 * 1024);
      if (body.consentAccepted !== true) {
        sendJson(res, 400, { error: 'Confirm the photo-sharing notice before scanning a meal photo.' });
        return true;
      }

      const actorKey = req.headers?.authorization
        ? await resolveOwnerUid(req, rootDir).catch(() => getClientIpHash(req, rootDir))
        : getClientIpHash(req, rootDir);
      const quota = consumePhotoScanQuota(actorKey, rootDir);

      const apiKey = resolveServerGeminiKey(rootDir);
      const result = await analyzeFoodImageServer({
        base64Image: body.base64Image,
        mimeType: body.mimeType,
        apiKey,
      });
      sendJson(res, 200, { ...result, quota });
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'AI analysis failed' });
    }
    return true;
  }

  // Test BYOK provider credentials & model (sends NO diary data)
  if (pathname === '/api/assistant/test' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'assistant_test', { max: 20, windowMs: 5 * 60_000 })) {
      return true;
    }
    try {
      const body = await readJsonBody(req, 64 * 1024);
      const ownerUid = await resolveOwnerUid(req, rootDir);
      let apiKey = body.apiKey;
      if (!apiKey && body.useExistingSession) {
        const sess = getCoachSession(getCoachTokenFromHeader(req), ownerUid, rootDir);
        apiKey = sess.apiKey;
      }
      const result = await testProviderConnection({
        provider: body.provider,
        apiKey,
        model: body.model,
        baseUrl: body.baseUrl,
        fetchImpl,
      });
      sendJson(res, 200, result);
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'Connection test failed.' });
    }
    return true;
  }

  // Create session-only BYOK AI Coach connection (never returns raw key)
  if (pathname === '/api/assistant/connect' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'assistant_connect', { max: 20, windowMs: 5 * 60_000 })) {
      return true;
    }
    try {
      const ownerUid = await resolveOwnerUid(req, rootDir);
      const body = await readJsonBody(req, 64 * 1024);
      if (body.verify !== false) {
        await testProviderConnection({
          provider: body.provider,
          apiKey: body.apiKey,
          model: body.model,
          baseUrl: body.baseUrl,
          fetchImpl,
        });
      }
      const created = createCoachSession({
        provider: body.provider,
        apiKey: body.apiKey,
        model: body.model,
        baseUrl: body.baseUrl,
        ownerUid,
        rootDir,
      });
      sendJson(res, 200, {
        sessionToken: created.sessionToken,
        ...created.metadata,
      });
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'Could not connect AI provider.' });
    }
    return true;
  }

  // Inspect active BYOK session metadata (no key returned)
  if (pathname === '/api/assistant/session' && req.method === 'GET') {
    try {
      const token = getCoachTokenFromHeader(req);
      if (!token) {
        sendJson(res, 200, { connected: false });
        return true;
      }
      const ownerUid = await resolveOwnerUid(req, rootDir);
      const sess = getCoachSession(token, ownerUid, rootDir);
      sendJson(res, 200, toSafeSessionMetadata(sess));
    } catch (e) {
      if (e.status === 401) {
        sendJson(res, 200, { connected: false, reason: e.message });
      } else {
        sendJson(res, e.status || 500, { error: e.message || 'Session check failed.' });
      }
    }
    return true;
  }

  // Switch model or replace key on active BYOK session
  if (pathname === '/api/assistant/session' && req.method === 'PATCH') {
    try {
      const ownerUid = await resolveOwnerUid(req, rootDir);
      const token = getCoachTokenFromHeader(req);
      const body = await readJsonBody(req, 64 * 1024);
      const metadata = updateCoachSession(
        token,
        ownerUid,
        {
          model: body.model,
          apiKey: body.apiKey,
          baseUrl: body.baseUrl,
        },
        rootDir
      );
      sendJson(res, 200, metadata);
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'Could not update AI session.' });
    }
    return true;
  }

  // Disconnect & wipe BYOK session
  if (pathname === '/api/assistant/session' && req.method === 'DELETE') {
    try {
      const ownerUid = await resolveOwnerUid(req, rootDir);
      const token = getCoachTokenFromHeader(req);
      deleteCoachSession(token, ownerUid, rootDir);
      sendJson(res, 200, { ok: true, connected: false });
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'Could not disconnect AI session.' });
    }
    return true;
  }

  // Ask AI Coach using ONLY the user's connected session provider & key
  if (pathname === '/api/assistant' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'assistant_ask', { max: 30, windowMs: 5 * 60_000 })) {
      return true;
    }
    try {
      const ownerUid = await resolveOwnerUid(req, rootDir);
      const token = getCoachTokenFromHeader(req);
      const sess = getCoachSession(token, ownerUid, rootDir);
      const body = await readJsonBody(req, 256 * 1024);
      const result = await runByokAssistantServer({
        message: body.message,
        contextSummary: body.contextSummary,
        preferences: body.preferences,
        catalogFoods: body.catalogFoods,
        session: sess,
        fetchImpl,
      });
      sendJson(res, 200, result);
    } catch (e) {
      sendJson(res, e.status || 500, { error: e.message || 'AI assistant failed' });
    }
    return true;
  }

  return false;
}
