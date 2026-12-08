import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rateBuckets = new Map();

export function readEnvValue(keyName, rootDir = process.cwd()) {
  if (process.env[keyName] !== undefined) return String(process.env[keyName]).trim();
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
      if (key === keyName) {
        return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }
  return '';
}

export function isProductionEnv(rootDir = process.cwd()) {
  const nodeEnv = readEnvValue('NODE_ENV', rootDir).toLowerCase();
  const vercelEnv = readEnvValue('VERCEL_ENV', rootDir).toLowerCase();
  const explicitProd = readEnvValue('CK_PRODUCTION', rootDir).toLowerCase();
  return nodeEnv === 'production' || vercelEnv === 'production' || explicitProd === 'true' || explicitProd === '1';
}

export function isDevMockAllowed(rootDir = process.cwd()) {
  if (isProductionEnv(rootDir)) return false;
  const allowFlag = readEnvValue('ALLOW_DEV_MOCK_AUTH', rootDir).toLowerCase();
  if (allowFlag === 'false' || allowFlag === '0') return false;
  return true;
}

export function isPublicPhotoScanEnabled(rootDir = process.cwd()) {
  const raw = readEnvValue('ALLOW_PUBLIC_PHOTO_SCAN', rootDir).toLowerCase();
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  // Disabled by default in production until spending/abuse controls are explicitly enabled
  return !isProductionEnv(rootDir);
}

export function getPhotoScanDailyCap(rootDir = process.cwd()) {
  const parsed = Number(readEnvValue('PHOTO_SCAN_DAILY_CAP', rootDir) || 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(100, Math.round(parsed)) : 10;
}

export function getSupportEmail(rootDir = process.cwd()) {
  return readEnvValue('SUPPORT_EMAIL', rootDir) || 'support@caloriekerala.app';
}

export function getAllowedOrigins(rootDir = process.cwd()) {
  const configured = readEnvValue('ALLOWED_ORIGINS', rootDir);
  if (configured) {
    return new Set(
      configured
        .split(',')
        .map((s) => s.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    );
  }
  if (isProductionEnv(rootDir)) {
    // Capacitor Android WebView runs on https://localhost / capacitor://localhost; web domain must be added via ALLOWED_ORIGINS
    return new Set(['https://localhost', 'capacitor://localhost', 'http://localhost']);
  }
  return new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:8787',
    'https://localhost',
    'capacitor://localhost',
  ]);
}

export function applyCorsAndSecurityHeaders(req, res, rootDir = process.cwd()) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
  res.setHeader('X-XSS-Protection', '0');

  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const origin = req.headers?.origin ? String(req.headers.origin).replace(/\/+$/, '') : '';
  const allowed = getAllowedOrigins(rootDir);
  const hostOriginHttps = req.headers?.host ? `https://${req.headers.host}` : '';
  const hostOriginHttp = req.headers?.host ? `http://${req.headers.host}` : '';

  if (origin) {
    const isSameOrigin = origin === hostOriginHttps || (!isProductionEnv(rootDir) && origin === hostOriginHttp);
    if (allowed.has(origin) || isSameOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (!isProductionEnv(rootDir) && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (reqPath.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
      return { corsBlocked: true };
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-AI-Coach-Session, X-Admin-Key'
  );

  return { corsBlocked: false };
}

export function isHttpsEnforcedAndInvalid(req, rootDir = process.cwd()) {
  const requireHttps = readEnvValue('REQUIRE_HTTPS', rootDir).toLowerCase() === 'true';
  const prod = isProductionEnv(rootDir);
  if (!requireHttps && !prod) return false;

  const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (forwardedProto) {
    if (forwardedProto === 'https') return false;
    return true;
  }

  const host = String(req.headers?.host || '').toLowerCase();
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    return requireHttps && !req.socket?.encrypted;
  }

  return !req.socket?.encrypted;
}

export function getClientIpHash(req, rootDir = process.cwd()) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const rawIp = forwarded || req.socket?.remoteAddress || 'unknown';
  const salt = readEnvValue('IP_HASH_SALT', rootDir) || 'caloriekerala-privacy-ip-salt';
  return crypto.createHash('sha256').update(`${salt}:${rawIp}`).digest('hex').slice(0, 16);
}

export function checkRateLimit(bucketKey, { max = 60, windowMs = 60_000, now = Date.now() } = {}) {
  const existing = rateBuckets.get(bucketKey);
  if (!existing || now >= existing.resetAt) {
    const entry = { count: 1, resetAt: now + windowMs };
    rateBuckets.set(bucketKey, entry);
    return { allowed: true, remaining: Math.max(0, max - 1), resetAt: entry.resetAt, retryAfterSec: 0 };
  }
  existing.count += 1;
  if (existing.count > max) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, resetAt: existing.resetAt, retryAfterSec };
  }
  return {
    allowed: true,
    remaining: Math.max(0, max - existing.count),
    resetAt: existing.resetAt,
    retryAfterSec: 0,
  };
}

export function enforceRateLimit(req, res, scope, opts) {
  const key = `${scope}:${opts?.actorKey || getClientIpHash(req)}`;
  const check = checkRateLimit(key, opts);
  if (!check.allowed) {
    res.statusCode = 429;
    res.setHeader('Retry-After', String(check.retryAfterSec));
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      error: `Too many requests. Please wait ${check.retryAfterSec}s before trying again.`,
      retryAfterSec: check.retryAfterSec,
    }));
    return false;
  }
  return true;
}

export function resetRateLimitsForTests() {
  rateBuckets.clear();
}

export function redactSensitiveText(input = '') {
  return String(input || '')
    .replace(/AIza[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/sk-(?:ant-|proj-|or-v1-)?[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/gsk_[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
    .replace(/Bearer\s+[0-9A-Za-z._-]{12,}/gi, 'Bearer [REDACTED]');
}

export function formatSafeErrorLog(err, req) {
  const pathOnly = req?.url ? String(req.url).split('?')[0] : 'unknown';
  return {
    ts: new Date().toISOString(),
    method: req?.method || 'UNKNOWN',
    path: pathOnly,
    status: err?.status || 500,
    message: redactSensitiveText(err?.message || 'Internal error').slice(0, 200),
  };
}
