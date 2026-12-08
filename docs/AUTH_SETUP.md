# Authentication, Account Isolation & Adaptive Estimator Setup

## 1. Local Development vs. Live Firebase Provider

CalorieKerala uses **Firebase Authentication** (Google Sign-In + Phone SMS OTP) paired with server-side JWT verification in `server/authVerifier.mjs` (`jose` RS256 JWKS verification against Google Secure Token public keys) and per-UID account persistence in `server/accountStore.mjs`.

- **When `VITE_FIREBASE_*` and `FIREBASE_PROJECT_ID` are unset (default local dev):**
  - `/api/auth/config` explicitly reports `devMockActive: true`.
  - The Sign-In modal and Settings display a visible **Development Mock Auth** banner.
  - Local dev endpoints (`/api/auth/dev-google`, `/api/auth/dev-phone-start`, `/api/auth/dev-phone-verify`) issue HMAC-SHA256 bearer tokens signed by a git-ignored server secret (`server/.data/dev-auth.secret`).
  - Simulated OTP verification accepts `123456`, supports `9876543210` (success), `0000000000` (simulated SMS failure), expiry simulation, resend cooldown (30s), change number, and strict 401/403 backend isolation across UIDs.
- **What is verified with mocks locally:** Real SMS delivery via carrier, Google OAuth consent screen popup/redirect, and Android Play Integrity / SafetyNet device attestation require live Firebase project credentials below and were exercised locally via the mock dev auth provider + unit/E2E tests.

---

## 2. Dashboard Credentials & Environment Variables Required for Live Auth

Create a project in the [Firebase Console](https://console.firebase.google.com/), then configure **Authentication → Sign-in method**:
1. Enable **Google** (set Project Support Email).
2. Enable **Phone** (configure test phone numbers during development if needed to bypass SMS quota).
3. Under **Authentication → Settings → Authorized domains**, add:
   - `localhost` (web dev)
   - Your production hostname when hosted later
   - `127.0.0.1` (if previewing locally on loopback IP)
4. Under **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Web Client**:
   - Ensure Authorized JavaScript origins include `http://localhost:5173` and `http://localhost:5174`.
   - Authorized redirect URIs include `https://<YOUR_PROJECT_ID>.firebaseapp.com/__/auth/handler`.

Add these variables to `.env.local` (never commit `.env.local`):

```dotenv
GEMINI_API_KEY=your_server_only_gemini_key
PORT=8787

VITE_FIREBASE_API_KEY=your_web_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
FIREBASE_PROJECT_ID=your-project-id
```

Note: `GEMINI_API_KEY`, `server/.data/dev-auth.secret`, and `server/.data/accounts.json` are server-only and excluded from the Vite client bundle (`dist/assets/*`).

---

## 3. Capacitor Android Build Requirements (WebView + Native OAuth / Phone)

`capacitor.config.json` uses:
- `appId`: `com.caloriekerala.app`
- `server.androidScheme`: `https` (`https://localhost` inside Android WebView)

For **Google Sign-In & Phone Auth on Android** to work cleanly:
1. Register an **Android App** (`com.caloriekerala.app`) inside **Firebase Console → Project Settings** and upload both your **debug** and **release SHA-1 & SHA-256** signing fingerprints (`./gradlew signingReport`).
2. Add `https://localhost` under Firebase **Authorized domains** if using Web SDK inside Capacitor, OR integrate `@capacitor-firebase/authentication` with Google Play Services / Chrome Custom Tabs for native Google account picker and Play Integrity SMS reCAPTCHA bypass.
3. Download `google-services.json` from Firebase Console into `android/app/google-services.json` before building a release APK (`npx cap sync android`).
4. Set Settings → **Optional External Proxy URL** to an HTTPS backend host reachable by the Android device so `/api/account/*`, `/api/analyze-food`, and `/api/assistant` do not point at local Vite dev middleware inside an APK.

---

## 4. Adaptive Maintenance Method & Guardrails (`src/data/adaptiveEstimator.js`)

- **Complete-Day Filter**: Only days explicitly toggled **"Day fully logged"** with `calories > 0` are included in `avgIntake`; partial or unlogged days are excluded.
- **Weight Trend Smoothing**: Daily weigh-ins are smoothed with EWMA ($\alpha = 0.25$) over a 28-day warm-up + 14-day evaluation window so single-day salt/water spikes do not trigger false target drops.
- **Energy Balance Formula**:
  $$\text{Estimated Maintenance} = \text{Avg Complete Intake} - \frac{\text{Weekly EWMA Trend (kg/wk)} \times 7700}{7}$$
  Exercise and logged steps are **not** subtracted or added separately here because actual body-weight change already captures total daily expenditure.
- **Coverage, Freshness & Noise Holds**: Requires $\ge 5$ complete logged days in 14d, $\ge 2$ complete days in the last 7d, $\ge 4$ weigh-ins spanning $\ge 7$ days, and latest weigh-in $\le 4$ days stale. Rejects erratic noise ($|\text{trend}| > 2\text{ kg/wk}$ or implied maintenance outside 900–5,500 kcal).
- **Weekly Check-In & Macro Locking**: Holds steady between 7-day check-ins, suppresses minor diffs ($< 50$ kcal), clamps weekly changes to $\pm 150$ kcal/day (respecting 1,200/1,500 kcal safety floors), preserves user-locked macros, records every change in target history, and applies updates only when explicitly accepted by the user.

---

## 5. Bring-Your-Own-Key (BYOK) AI Coach & Production Hosting Setup

- **Strict AI Coach Isolation**: AI Coach routes (`/api/assistant`, `/api/assistant/test`, `/api/assistant/connect`, `/api/assistant/session`) use only the user's session-scoped BYOK credentials (`X-AI-Coach-Session`) stored in server memory (`server/byokSessionStore.mjs`) and never fall back to `GEMINI_API_KEY`. Photo Scan (`/api/analyze-food`) stays separately on `GEMINI_API_KEY`.
- **Production Proxy & CORS**:
  - Locally, Vite middleware (`vite.config.js`) serves `/api/*`; for standalone Node hosting or mobile APKs, run `server/gemini-proxy.mjs` behind an HTTPS reverse proxy (e.g., Nginx, Caddy, Vercel/Render/Fly) and restrict `Access-Control-Allow-Origin` in `server/gemini-proxy.mjs` to your deployed origin(s) rather than `*`.
  - Keep `HTTPS` enabled in production so BYOK keys in JSON bodies and `X-AI-Coach-Session` / `Authorization` headers are encrypted in transit.
- **Arbitrary Base URLs vs. Allowlist**:
  - `openai_compatible` currently permits only verified HTTPS endpoints in `COMPATIBLE_BASE_URL_ALLOWLIST` with `redirect: 'error'`.
  - Do not enable arbitrary user-entered base URLs until the backend performs DNS resolution checks blocking loopback/private/link-local CIDRs (preventing DNS rebinding SSRF) and disables or re-validates HTTP redirects.
- **Multi-Instance Session Store**:
  - `server/byokSessionStore.mjs` stores ephemeral sessions in single-process memory (2-hour TTL). If deploying multiple stateless/serverless backend replicas, back `byokSessionStore` with Redis or encrypted stateless session tokens (never persisted in browser `localStorage`).

