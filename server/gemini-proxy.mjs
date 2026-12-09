import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { handleAuthAndAccountRoutes } from './accountRoutes.mjs';
import { handleAiRoutes } from './assistantRoutes.mjs';
import { handleFeedbackRoutes } from './feedbackRoutes.mjs';
import { handleFoodCatalogRoutes } from './foodCatalogRoutes.mjs';
import { closeAllDbs, getDb } from './db.mjs';
import { applyCorsAndSecurityHeaders, formatSafeErrorLog } from './security.mjs';

const PORT = Number(process.env.PORT || 8787);
const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// Initialize database and run migrations eagerly on boot
getDb(ROOT_DIR);

function tryServeStaticSpa(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (!fs.existsSync(DIST_DIR)) return false;

  const urlObj = new URL(req.url, 'http://localhost');
  if (urlObj.pathname.startsWith('/api/')) return false;

  const cleanRel = decodeURIComponent(urlObj.pathname).replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, cleanRel);

  // Prevent path traversal outside dist/
  if (candidate.startsWith(DIST_DIR) && cleanRel && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    const ext = path.extname(candidate).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    if (cleanRel.startsWith('assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=300');
    }
    res.statusCode = 200;
    if (req.method === 'HEAD') {
      res.end();
      return true;
    }
    fs.createReadStream(candidate).pipe(res);
    return true;
  }

  // SPA history fallback for deep links (/privacy, /terms, /delete-account, etc.)
  const indexHtml = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtml)) return false;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(indexHtml).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  applyCorsAndSecurityHeaders(req, res, ROOT_DIR);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (await handleAuthAndAccountRoutes(req, res, ROOT_DIR)) return;
    if (await handleAiRoutes(req, res, ROOT_DIR)) return;
    if (await handleFeedbackRoutes(req, res, ROOT_DIR)) return;
    if (await handleFoodCatalogRoutes(req, res, ROOT_DIR)) return;
    if (tryServeStaticSpa(req, res)) return;
  } catch (e) {
    console.error('[server-error]', JSON.stringify(formatSafeErrorLog(e, req)));
    res.writeHead(e.status || 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: e.message || 'Server error' }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.requestTimeout = 35_000;
server.headersTimeout = 15_000;

server.listen(PORT, () => {
  console.log(`CalorieKerala server listening on http://localhost:${PORT} (SPA static: ${fs.existsSync(DIST_DIR) ? 'enabled' : 'api-only'})`);
});

function shutdown() {
  server.close(() => {
    closeAllDbs();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
