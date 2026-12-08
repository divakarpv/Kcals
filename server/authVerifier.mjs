import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isDevMockAllowed, isProductionEnv, readEnvValue } from './security.mjs';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/robot/v1/metadata/jwk/securetoken@system.gserviceaccount.com')
);

const secretCache = new Map();

export function getFirebaseServerConfig(rootDir = process.cwd()) {
  const projectId =
    readEnvValue('FIREBASE_PROJECT_ID', rootDir) ||
    readEnvValue('VITE_FIREBASE_PROJECT_ID', rootDir);
  const apiKey = readEnvValue('VITE_FIREBASE_API_KEY', rootDir);
  const authDomain = readEnvValue('VITE_FIREBASE_AUTH_DOMAIN', rootDir);
  const appId = readEnvValue('VITE_FIREBASE_APP_ID', rootDir);

  const missingVars = [];
  if (!apiKey) missingVars.push('VITE_FIREBASE_API_KEY');
  if (!authDomain) missingVars.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!projectId) missingVars.push('VITE_FIREBASE_PROJECT_ID (or FIREBASE_PROJECT_ID)');
  if (!appId) missingVars.push('VITE_FIREBASE_APP_ID');

  const firebaseConfigured = Boolean(projectId && apiKey && authDomain && appId);
  const production = isProductionEnv(rootDir);
  const devMockActive = !firebaseConfigured && isDevMockAllowed(rootDir);
  const authAvailable = firebaseConfigured || devMockActive;

  let provider = 'dev-mock';
  let unavailableReason = null;
  if (firebaseConfigured) {
    provider = 'firebase';
  } else if (!devMockActive) {
    provider = 'unavailable';
    unavailableReason = production
      ? 'Cloud sign-in is unavailable because Firebase production credentials are not configured yet. Local on-device tracking remains active.'
      : 'Development mock sign-in is disabled and Firebase credentials are not configured.';
  }

  return {
    provider,
    firebaseConfigured,
    projectId,
    missingVars,
    devMockActive,
    authAvailable,
    production,
    enabledMethods: authAvailable ? ['google', 'phone'] : [],
    unavailableReason,
  };
}

export function getServerSigningSecret(rootDir = process.cwd(), kind = 'dev-auth') {
  const envKeyName = kind === 'byok' ? 'BYOK_SESSION_SECRET' : 'DEV_AUTH_SECRET';
  const fromEnv = readEnvValue(envKeyName, rootDir) || readEnvValue('AUTH_SESSION_SECRET', rootDir);
  if (fromEnv) return fromEnv;

  const cacheKey = `${rootDir}::${kind}`;
  if (secretCache.has(cacheKey)) return secretCache.get(cacheKey);

  const dataDir = path.join(rootDir, 'server', '.data');
  const fileName = kind === 'byok' ? 'byok-session.secret' : 'dev-auth.secret';
  const secretPath = path.join(dataDir, fileName);

  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing) {
        secretCache.set(cacheKey, existing);
        return existing;
      }
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
    secretCache.set(cacheKey, generated);
    return generated;
  } catch {
    const ephemeral = crypto.randomBytes(32).toString('hex');
    secretCache.set(cacheKey, ephemeral);
    return ephemeral;
  }
}

export function signDevSessionToken(payload, rootDir = process.cwd(), ttlSeconds = 60 * 60 * 24 * 7) {
  const cfg = getFirebaseServerConfig(rootDir);
  if (!cfg.devMockActive) {
    throw Object.assign(new Error('Development mock token signing is disabled in this environment.'), { status: 403 });
  }
  const secret = getServerSigningSecret(rootDir, 'dev-auth');
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
    iss: 'caloriekerala-dev-auth',
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest('base64url');
  return `${headerB64}.${payloadB64}.${sig}`;
}

export function verifyDevSessionToken(token, rootDir = process.cwd()) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw Object.assign(new Error('Invalid session token.'), { status: 401 });
  const [headerB64, payloadB64, sigB64] = parts;
  const secret = getServerSigningSecret(rootDir, 'dev-auth');
  const expectedSig = crypto.createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw Object.assign(new Error('Invalid session signature.'), { status: 401 });
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw Object.assign(new Error('Malformed session payload.'), { status: 401 });
  }

  const now = Math.floor(Date.now() / 1000);
  if (!parsed?.uid || (parsed.exp && parsed.exp < now)) {
    throw Object.assign(new Error('Session expired. Please sign in again.'), { status: 401 });
  }
  return parsed;
}

export async function verifyBearerToken(req, rootDir = process.cwd()) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw Object.assign(new Error('Authentication required. Missing Bearer token.'), { status: 401 });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw Object.assign(new Error('Authentication required. Empty Bearer token.'), { status: 401 });
  }

  const cfg = getFirebaseServerConfig(rootDir);
  if (cfg.firebaseConfigured) {
    try {
      const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
        issuer: `https://securetoken.google.com/${cfg.projectId}`,
        audience: cfg.projectId,
      });
      return {
        uid: payload.user_id || payload.sub,
        email: payload.email || null,
        phoneNumber: payload.phone_number || null,
        name: payload.name || null,
        provider: payload.firebase?.sign_in_provider || 'firebase',
        isDevMock: false,
      };
    } catch {
      throw Object.assign(new Error('Invalid or expired authentication token.'), { status: 401 });
    }
  }

  if (!cfg.devMockActive) {
    throw Object.assign(
      new Error('Cloud sign-in is unavailable because production Firebase credentials are not configured.'),
      { status: 503 }
    );
  }

  const devClaims = verifyDevSessionToken(token, rootDir);
  return {
    uid: devClaims.uid,
    email: devClaims.email || null,
    phoneNumber: devClaims.phoneNumber || null,
    name: devClaims.name || null,
    provider: devClaims.provider || 'dev-mock',
    isDevMock: true,
  };
}
