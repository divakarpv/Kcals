# CalorieKerala Production Web Deployment & Operations Guide

## 1. Architecture Overview

- **Frontend**: React + Vite SPA (`dist/`), code-split with lazy route chunks (`FoodSearch`, `Assistant`, `AIScan`, `Steps`, `WeightLog`, `MealPlanner`, `Settings`, `PublicInfoPages`) and SPA history fallback for `/privacy`, `/terms`, `/delete-account`, `/food`, `/coach`, `/settings`, etc.
- **API & Static Server**: `server/gemini-proxy.mjs` (Node 24+) serves both `/api/*` endpoints and static assets in `dist/`, with graceful shutdown (`SIGINT`/`SIGTERM`), security headers, rate limiting, CORS origin enforcement, and optional `REQUIRE_HTTPS=true`.
- **Database**: Relational SQLite database via Node's built-in `node:sqlite` (`DatabaseSync` with WAL mode, `busy_timeout = 5000`, foreign keys) configured with explicit versioned migrations in `server/db.mjs`.

---

## 2. Environment Variables (with Placeholders)

Configure these on your production host (never commit `.env` or secrets to Git):

| Variable | Required? | Purpose & Example |
|---|---|---|
| `NODE_ENV` | **Yes** | `production` (explicitly disables dev mock sign-in and enables public safety defaults) |
| `PORT` | Optional | Listening port (default `8787`) |
| `REQUIRE_HTTPS` | **Recommended** | `true` (rejects plain HTTP forwarded traffic in production with `426`) |
| `ALLOWED_ORIGINS` | **Yes** | `https://caloriekerala.app,https://www.caloriekerala.app,https://localhost,capacitor://localhost` |
| `DATABASE_PATH` | **Yes (Volume)** | Persistent volume path, e.g. `/app/server/.data/caloriekerala.db` |
| `BYOK_SESSION_SECRET` | **Yes** | 64-char random hex secret (`openssl rand -hex 32`) sealing BYOK AI Coach tokens |
| `ADMIN_REVIEW_KEY` | **Yes** | Private secret passphrase for Owner Feedback Inbox triage (`/api/admin/feedback`) |
| `SUPPORT_EMAIL` | **Yes** | Public support inbox shown in Privacy, Deletion, and Feedback screens (`support@caloriekerala.app`) |
| `FIREBASE_PROJECT_ID` | **Yes (for Sync)** | Firebase Project ID used by `server/authVerifier.mjs` JWKS verification |
| `VITE_FIREBASE_API_KEY` | **Yes (Build-time)** | Firebase Web SDK API key (public) |
| `VITE_FIREBASE_AUTH_DOMAIN` | **Yes (Build-time)** | `<your-project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | **Yes (Build-time)** | Same Firebase Project ID |
| `VITE_FIREBASE_APP_ID` | **Yes (Build-time)** | Firebase Web App ID |
| `VITE_API_BASE_URL` | Optional / Android | Leave empty for same-origin web; set `https://api.caloriekerala.app` when building Android |
| `ALLOW_PUBLIC_PHOTO_SCAN` | Optional | Keep `false` on public launch until upload limits/budget alerts are approved |
| `PHOTO_SCAN_DAILY_CAP` | Optional | Max daily scans per IP/UID when Photo Scan is enabled (default `10`) |
| `GEMINI_API_KEY` | Optional | Server-only Gemini key used **only** by `/api/analyze-food` when enabled |

---

## 3. Database Setup, Legacy Migration, Backup & Restore

### Migrations
- Schema migrations (`001_initial_schema`, `002_feedback_and_deletion`, `003_byok_revocations_and_photo_quota`) run automatically on server boot and can be verified manually:
  ```bash
  npm run db:migrate
  ```
- **Legacy `accounts.json` Preservation**: If `server/.data/accounts.json` exists from local pre-release usage, `migrateLegacyAccountsJson` imports every account atomically into SQLite once and saves an untouched copy to `accounts.json.migrated.bak`.

### Documented Backup & Restore Procedure
- **Create a hot consistent snapshot (safe while server is running in WAL mode):**
  ```bash
  npm run db:backup
  # or custom destination:
  node scripts/db-ops.mjs backup /mnt/backups/ck-2026-12-06.db
  ```
  Outputs JSON with file path, byte size, and SHA-256 checksum. Store backups on encrypted off-host storage and rotate on a **30-day retention schedule** matching the Privacy Policy deletion commitment.
- **Restore from a verified backup:**
  1. Stop the Node process (`SIGTERM` / platform scale-down).
  2. Run `node scripts/db-ops.mjs restore /mnt/backups/ck-2026-12-06.db` (validates `PRAGMA integrity_check`, clears stale WAL/SHM files, restores DB, and verifies table counts).
  3. Restart the service and confirm `GET /api/health` returns `{ "ok": true, "dbOk": true }`.

---

## 4. Multi-Instance Hosting vs. Single-Instance Persistent Disk

- **Single Container + Persistent Volume (`render.yaml`, `Dockerfile`, Fly.io Volume, or VPS):**
  Works out of the box with `DATABASE_PATH` pointing to the mounted persistent volume.
- **Multi-Instance Scaling:**
  - `server/byokSessionStore.mjs` seals BYOK API keys into AES-256-GCM tokens (`BYOK_SESSION_SECRET`), so **connected AI Coach requests succeed across any replica** sharing `BYOK_SESSION_SECRET`!
  - However, SQLite + rate-limiter memory buckets assume a **single writer Node instance**. If scaling to multiple horizontal replicas behind a load balancer, migrate `DATABASE_PATH` SQLite to shared PostgreSQL + Redis rate-limit/revocation store (and ensure sticky or shared storage for `client_mutations`).

---

## 5. Reproducible Build, Routing, HTTPS, Health Checks & Rollback

1. **Local / Container Build:**
   ```bash
   docker build \
     --build-arg VITE_FIREBASE_API_KEY=... \
     --build-arg VITE_FIREBASE_AUTH_DOMAIN=... \
     --build-arg VITE_FIREBASE_PROJECT_ID=... \
     --build-arg VITE_FIREBASE_APP_ID=... \
     -t caloriekerala-web:1.0.0 .
   ```
2. **Routing & Deep Links:** `server/gemini-proxy.mjs` serves `dist/assets/*` with immutable cache headers, routes `/api/*` directly to backend handlers (`Cache-Control: no-store`), and falls back non-API `GET` paths (`/privacy`, `/terms`, `/delete-account`, `/food`, `/settings`) to `dist/index.html` (`200 OK`) so browser refreshes never 404.
3. **Domain & HTTPS:** Configure Render / Cloudflare / Caddy / Nginx TLS termination in front of port `8787`, passing `X-Forwarded-Proto: https` and setting `REQUIRE_HTTPS=true` and `ALLOWED_ORIGINS=https://your-domain`.
4. **Health Check:** Configure readiness probe on `GET /api/health`. Expected response when healthy: `200 OK` with `"ok": true, "dbOk": true, "migrations": 3`.
5. **Rollback:** Tag every container image or Git release (`v1.0.0`, `v1.0.1`). To roll back:
   - Re-deploy the previous immutable container tag / Render commit.
   - Because SQLite schema migrations (`001`–`003`) are strictly additive, rolling back one minor code release does not break existing database rows; if a future breaking schema change is introduced, restore the pre-deploy `db:backup` snapshot before booting the older container.

---

## 6. Automated CI & Approval Gate

- `.github/workflows/web-ci-deploy.yml` runs `lint`, `npm test`, `npm run db:migrate`, and `npm run build` on every push/PR, and **never deploys automatically**.
- Production deployment only triggers via `workflow_dispatch` when `deploy_target == "deploy-hook"` AND `approval_phrase == "PUBLISH"`.
