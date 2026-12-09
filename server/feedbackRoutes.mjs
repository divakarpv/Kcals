import crypto from 'node:crypto';
import { getDb } from './db.mjs';
import { verifyBearerToken } from './authVerifier.mjs';
import {
  applyCorsAndSecurityHeaders,
  enforceRateLimit,
  getClientIpHash,
  getSupportEmail,
  isHttpsEnforcedAndInvalid,
  readEnvValue,
  redactSensitiveText,
} from './security.mjs';
import { readJsonBody } from './geminiHandler.mjs';

const VALID_CATEGORIES = new Set(['feature', 'bug', 'incorrect_food']);
const VALID_STATUSES = new Set(['new', 'planned', 'resolved']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export function isAdminAuthorized(req, verifiedUser, rootDir) {
  const adminKey = readEnvValue('ADMIN_REVIEW_KEY', rootDir);
  const providedKey = String(req.headers?.['x-admin-key'] || '').trim();
  if (adminKey && providedKey) {
    const a = Buffer.from(adminKey);
    const b = Buffer.from(providedKey);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  const adminUids = readEnvValue('ADMIN_UIDS', rootDir)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (verifiedUser?.uid && adminUids.includes(verifiedUser.uid)) {
    return true;
  }
  return false;
}

function sanitizeBugContext(rawContext) {
  if (!rawContext || typeof rawContext !== 'object') return null;
  const allow = {};
  if (rawContext.appVersion) allow.appVersion = String(rawContext.appVersion).slice(0, 32);
  if (rawContext.platform) allow.platform = String(rawContext.platform).slice(0, 64);
  if (rawContext.theme) allow.theme = String(rawContext.theme).slice(0, 24);
  if (rawContext.screen) allow.screen = String(rawContext.screen).slice(0, 48);
  return Object.keys(allow).length ? allow : null;
}

export function createFeedbackSubmission(payload = {}, { uid = null, ipHash = null } = {}, rootDir = process.cwd()) {
  const category = String(payload.category || '').trim();
  if (!VALID_CATEGORIES.has(category)) {
    throw Object.assign(new Error('Select a valid category: Suggest a feature, Report a bug, or Report incorrect food.'), { status: 400 });
  }

  // Honeypot anti-spam trap (bots fill hidden website/company fields)
  if (payload.website && String(payload.website).trim() !== '') {
    throw Object.assign(new Error('Spam verification failed.'), { status: 400 });
  }

  const cleanMessage = redactSensitiveText(String(payload.message || '')).trim();
  if (cleanMessage.length < 8) {
    throw Object.assign(new Error('Please describe your feedback in at least 8 characters.'), { status: 400 });
  }
  if (cleanMessage.length > 2000) {
    throw Object.assign(new Error('Feedback message must be 2,000 characters or fewer.'), { status: 400 });
  }

  const replyEmail = String(payload.replyEmail || '').trim().slice(0, 160);
  if (replyEmail && !EMAIL_REGEX.test(replyEmail)) {
    throw Object.assign(new Error('Enter a valid optional email address, or leave it blank.'), { status: 400 });
  }

  const foodId = payload.foodId ? String(payload.foodId).trim().slice(0, 64) : null;
  const foodName = payload.foodName ? String(payload.foodName).trim().slice(0, 120) : null;
  const foodSource = payload.foodSource ? String(payload.foodSource).trim().slice(0, 120) : null;
  const context = category === 'bug' || payload.includeDiagnostics ? sanitizeBugContext(payload.context) : null;

  const db = getDb(rootDir);
  const now = new Date().toISOString();
  const id = `fb_${crypto.randomBytes(6).toString('hex')}`;

  db.prepare(`
    INSERT INTO feedback_submissions (
      id, uid, category, message, reply_email,
      food_id, food_name, food_source,
      status, context_json, client_ip_hash, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    uid || null,
    category,
    cleanMessage,
    replyEmail || null,
    foodId,
    foodName,
    foodSource,
    'new',
    context ? JSON.stringify(context) : null,
    ipHash || null,
    now,
    now
  );

  return {
    id,
    category,
    status: 'new',
    foodName,
    createdAt: now,
  };
}

export function listFeedbackSubmissions({ status = 'all', sort = 'newest', limit = 100 } = {}, rootDir = process.cwd()) {
  const db = getDb(rootDir);
  const orderSql = sort === 'oldest' ? 'ASC' : 'DESC';
  const cleanLimit = Math.max(1, Math.min(250, Number(limit) || 100));

  const rows = status && status !== 'all' && VALID_STATUSES.has(status)
    ? db
        .prepare(`SELECT * FROM feedback_submissions WHERE status = ? ORDER BY created_at ${orderSql} LIMIT ?`)
        .all(status, cleanLimit)
    : db
        .prepare(`SELECT * FROM feedback_submissions ORDER BY created_at ${orderSql} LIMIT ?`)
        .all(cleanLimit);

  return rows.map((r) => ({
    id: r.id,
    uid: r.uid ? `${String(r.uid).slice(0, 8)}…` : null,
    category: r.category,
    message: r.message,
    replyEmail: r.reply_email || null,
    foodId: r.food_id || null,
    foodName: r.food_name || null,
    foodSource: r.food_source || null,
    status: r.status,
    context: r.context_json ? JSON.parse(r.context_json) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function updateFeedbackStatus(id, status, rootDir = process.cwd()) {
  if (!VALID_STATUSES.has(status)) {
    throw Object.assign(new Error('Status must be new, planned, or resolved.'), { status: 400 });
  }
  const db = getDb(rootDir);
  const now = new Date().toISOString();
  const result = db.prepare('UPDATE feedback_submissions SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
  if (!result.changes) {
    throw Object.assign(new Error('Feedback submission not found.'), { status: 404 });
  }
  const updated = db.prepare('SELECT id, status, updated_at FROM feedback_submissions WHERE id = ?').get(id);
  return { id: updated.id, status: updated.status, updatedAt: updated.updated_at };
}

export async function handleFeedbackRoutes(req, res, rootDir = process.cwd()) {
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname;

  if (pathname !== '/api/feedback' && !pathname.startsWith('/api/admin/feedback')) {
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

  // Public or signed-in user feedback submission
  if (pathname === '/api/feedback' && req.method === 'POST') {
    if (!enforceRateLimit(req, res, 'feedback_submit', { max: 10, windowMs: 15 * 60_000 })) {
      return true;
    }
    try {
      let uid = null;
      if (req.headers?.authorization) {
        try {
          const auth = await verifyBearerToken(req, rootDir);
          uid = auth.uid;
        } catch {
          uid = null;
        }
      }
      const body = await readJsonBody(req, 32 * 1024);
      const created = createFeedbackSubmission(
        body,
        { uid, ipHash: getClientIpHash(req, rootDir) },
        rootDir
      );
      sendJson(res, 201, {
        ok: true,
        submission: created,
        supportEmail: getSupportEmail(rootDir),
      });
    } catch (e) {
      sendJson(res, e.status || 400, {
        error: e.message || 'Could not save feedback.',
        supportEmail: getSupportEmail(rootDir),
      });
    }
    return true;
  }

  // Admin review routes (strictly gated by ADMIN_REVIEW_KEY or ADMIN_UIDS)
  if (pathname.startsWith('/api/admin/feedback')) {
    if (!enforceRateLimit(req, res, 'feedback_admin', { max: 40, windowMs: 60_000 })) {
      return true;
    }

    let verifiedUser = null;
    if (req.headers?.authorization) {
      try {
        verifiedUser = await verifyBearerToken(req, rootDir);
      } catch {
        verifiedUser = null;
      }
    }

    if (!isAdminAuthorized(req, verifiedUser, rootDir)) {
      sendJson(res, 403, { error: 'Owner review authorization required (invalid X-Admin-Key or admin account).' });
      return true;
    }

    if (pathname === '/api/admin/feedback' && req.method === 'GET') {
      const status = urlObj.searchParams.get('status') || 'all';
      const sort = urlObj.searchParams.get('sort') || 'newest';
      const items = listFeedbackSubmissions({ status, sort }, rootDir);
      sendJson(res, 200, { items, count: items.length });
      return true;
    }

    const match = pathname.match(/^\/api\/admin\/feedback\/([^/]+)$/);
    if (match && req.method === 'PATCH') {
      try {
        const body = await readJsonBody(req, 8 * 1024);
        const updated = updateFeedbackStatus(match[1], body.status, rootDir);
        sendJson(res, 200, { ok: true, item: updated });
      } catch (e) {
        sendJson(res, e.status || 400, { error: e.message || 'Could not update feedback status.' });
      }
      return true;
    }

    sendJson(res, 404, { error: 'Feedback admin route not found.' });
    return true;
  }

  return false;
}
