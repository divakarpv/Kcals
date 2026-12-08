import crypto from 'node:crypto';
import { redactSecret, validateProviderConfig } from './aiProviders.mjs';
import { getServerSigningSecret } from './authVerifier.mjs';
import { getDb } from './db.mjs';

const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const sessions = new Map();
const memoryRevocations = new Set();

function hashToken(token = '') {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function deriveAesKey(rootDir = process.cwd()) {
  const rawSecret = getServerSigningSecret(rootDir, 'byok');
  return crypto.createHash('sha256').update(`ck_byok_aes:${rawSecret}`).digest();
}

function sealSessionPayload(payload, rootDir = process.cwd()) {
  const key = deriveAesKey(rootDir);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `ckbyok1.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${tag.toString('base64url')}`;
}

function unsealSessionToken(token, rootDir = process.cwd()) {
  if (typeof token !== 'string' || !token.startsWith('ckbyok1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  try {
    const [, ivB64, ctB64, tagB64] = parts;
    const key = deriveAesKey(rootDir);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(ctB64, 'base64url')),
      decipher.final(),
    ]);
    return JSON.parse(dec.toString('utf8'));
  } catch {
    return null;
  }
}

function isTokenRevoked(token, rootDir = process.cwd()) {
  const h = hashToken(token);
  if (memoryRevocations.has(h)) return true;
  if (!rootDir) return false;
  try {
    const db = getDb(rootDir);
    const row = db.prepare('SELECT token_hash FROM revoked_coach_sessions WHERE token_hash = ?').get(h);
    if (row) {
      memoryRevocations.add(h);
      return true;
    }
  } catch {
    // Ignore DB lookup fallback errors
  }
  return false;
}

function markTokenRevoked(token, ownerUid, expiresAt, rootDir = process.cwd()) {
  const h = hashToken(token);
  memoryRevocations.add(h);
  if (!rootDir) return;
  try {
    const db = getDb(rootDir);
    const now = Date.now();
    db.prepare('DELETE FROM revoked_coach_sessions WHERE expires_at <= ?').run(now);
    db.prepare(`
      INSERT OR REPLACE INTO revoked_coach_sessions (token_hash, owner_uid, revoked_at, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(h, String(ownerUid || 'guest'), new Date().toISOString(), Number(expiresAt) || now + DEFAULT_TTL_MS);
  } catch {
    // Ignore persistence failure for revocation cache
  }
}

function pruneExpired(now = Date.now()) {
  for (const [token, sess] of sessions.entries()) {
    if (now >= sess.expiresAt) {
      sessions.delete(token);
    }
  }
}

export function maskKeyHint(apiKey = '') {
  const clean = String(apiKey || '').trim();
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export function toSafeSessionMetadata(sess) {
  if (!sess) return null;
  return {
    connected: true,
    provider: sess.provider,
    providerLabel: sess.providerLabel,
    model: sess.model,
    baseUrl: sess.baseUrl,
    keyHint: sess.keyHint,
    expiresAt: new Date(sess.expiresAt).toISOString(),
  };
}

export function createCoachSession({
  provider,
  apiKey,
  model,
  baseUrl,
  ownerUid = 'guest',
  ttlMs = DEFAULT_TTL_MS,
  rootDir = process.cwd(),
}) {
  pruneExpired();
  const validated = validateProviderConfig({ provider, apiKey, model, baseUrl });
  const now = Date.now();
  const expiresAt = now + Math.max(1, Number(ttlMs) || DEFAULT_TTL_MS);
  const cleanUid = String(ownerUid || 'guest');

  const sealedPayload = {
    jti: crypto.randomBytes(12).toString('hex'),
    u: cleanUid,
    p: validated.provider,
    pl: validated.providerLabel,
    m: validated.model,
    b: validated.baseUrl,
    k: validated.apiKey,
    c: now,
    e: expiresAt,
  };

  const token = sealSessionPayload(sealedPayload, rootDir);
  const session = {
    token,
    ownerUid: cleanUid,
    provider: validated.provider,
    providerLabel: validated.providerLabel,
    model: validated.model,
    baseUrl: validated.baseUrl,
    apiKey: validated.apiKey,
    keyHint: maskKeyHint(validated.apiKey),
    createdAt: now,
    expiresAt,
  };

  sessions.set(token, session);
  return {
    sessionToken: token,
    metadata: toSafeSessionMetadata(session),
  };
}

export function getCoachSession(token, ownerUid = 'guest', rootDir = process.cwd()) {
  pruneExpired();
  if (!token || typeof token !== 'string') {
    throw Object.assign(new Error('No AI Coach session connected. Open Connect AI to enter your API key.'), { status: 401 });
  }
  if (isTokenRevoked(token, rootDir)) {
    sessions.delete(token);
    throw Object.assign(new Error('AI Coach session expired or disconnected. Reconnect your API key to continue.'), { status: 401 });
  }

  let sess = sessions.get(token);
  if (!sess) {
    // Recover seamlessly across server restarts / stateless instances via AES-256-GCM sealed token
    const unsealed = unsealSessionToken(token, rootDir);
    if (!unsealed) {
      throw Object.assign(new Error('AI Coach session expired or disconnected. Reconnect your API key to continue.'), { status: 401 });
    }
    sess = {
      token,
      ownerUid: String(unsealed.u || 'guest'),
      provider: unsealed.p,
      providerLabel: unsealed.pl,
      model: unsealed.m,
      baseUrl: unsealed.b || null,
      apiKey: unsealed.k,
      keyHint: maskKeyHint(unsealed.k),
      createdAt: unsealed.c,
      expiresAt: unsealed.e,
    };
  }

  if (sess.ownerUid !== String(ownerUid || 'guest')) {
    throw Object.assign(new Error('Forbidden: AI Coach session belongs to a different signed-in account.'), { status: 403 });
  }
  if (Date.now() >= sess.expiresAt) {
    sessions.delete(token);
    throw Object.assign(new Error('AI Coach session expired. Reconnect your API key to continue.'), { status: 401 });
  }
  return sess;
}

export function updateCoachSession(token, ownerUid = 'guest', updates = {}, rootDir = process.cwd()) {
  const existing = getCoachSession(token, ownerUid, rootDir);
  const next = validateProviderConfig({
    provider: existing.provider,
    apiKey: updates.apiKey !== undefined ? updates.apiKey : existing.apiKey,
    model: updates.model !== undefined ? updates.model : existing.model,
    baseUrl: updates.baseUrl !== undefined ? updates.baseUrl : existing.baseUrl,
  });

  const updated = {
    ...existing,
    model: next.model,
    apiKey: next.apiKey,
    baseUrl: next.baseUrl,
    keyHint: maskKeyHint(next.apiKey),
  };
  sessions.set(token, updated);

  const rotatedToken = sealSessionPayload(
    {
      jti: crypto.randomBytes(12).toString('hex'),
      u: updated.ownerUid,
      p: updated.provider,
      pl: updated.providerLabel,
      m: updated.model,
      b: updated.baseUrl,
      k: updated.apiKey,
      c: updated.createdAt,
      e: updated.expiresAt,
    },
    rootDir
  );
  sessions.set(rotatedToken, { ...updated, token: rotatedToken });

  return {
    ...toSafeSessionMetadata(updated),
    sessionToken: rotatedToken,
  };
}

export function deleteCoachSession(token, ownerUid = 'guest', rootDir = process.cwd()) {
  if (!token || typeof token !== 'string') return false;
  const sess = sessions.get(token) || (() => {
    const unsealed = unsealSessionToken(token, rootDir);
    return unsealed ? { ownerUid: String(unsealed.u || 'guest'), expiresAt: unsealed.e } : null;
  })();
  if (!sess) return false;
  if (sess.ownerUid !== String(ownerUid || 'guest')) {
    throw Object.assign(new Error('Forbidden: cannot disconnect another account session.'), { status: 403 });
  }
  sessions.delete(token);
  markTokenRevoked(token, sess.ownerUid, sess.expiresAt, rootDir);
  return true;
}

export function clearInMemoryCoachSessionsForTests() {
  sessions.clear();
  memoryRevocations.clear();
}

export function sanitizeForLogs(val, key = '') {
  return redactSecret(String(val || ''), key);
}
