# CalorieKerala Android Release & Google Play Closed Beta Guide

## 1. Release Build Configuration Summary

- **Application ID**: `com.caloriekerala.app` (`android/app/build.gradle`, `capacitor.config.json`)
- **App Name**: `CalorieKerala`
- **Versioning**: Dynamic via `CK_VERSION_CODE` (default `1`) and `CK_VERSION_NAME` (default `1.0.0`)
- **SDK Targets (`android/variables.gradle`)**: `minSdkVersion 26` (Android 8.0+), `compileSdkVersion 37`, `targetSdkVersion 37`
- **Release Optimization**: `minifyEnabled true` + `shrinkResources true` + ProGuard rules
- **Network Security**: `server.androidScheme: "https"`, `allowMixedContent: false`, `android:usesCleartextTraffic="false"`
- **Backup Security**: `android:allowBackup="false"`
- **Permissions (`AndroidManifest.xml`)**:
  - `INTERNET` — cloud sync, Open Food Facts lookup, feedback, and user-initiated BYOK AI Coach
  - `CAMERA` (optional hardware) — meal photo & barcode scanning
  - `ACTIVITY_RECOGNITION` (optional hardware) — Android step counter
  - *Removed `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`*: Capacitor Camera uses Android's system Photo Picker, avoiding restricted Google Play Photo/Video permission rejections.

---

## 2. Signing Setup (Keys Kept Out of Repository)

Never commit `.keystore`, `.jks`, or `keystore.properties` files to Git (`.gitignore` excludes all of them).

### Generate Upload Keystore Locally (One-Time)
```bash
keytool -genkeypair -v \
  -keystore caloriekerala-upload.jks \
  -alias caloriekerala-upload \
  -keyalg RSA -keysize 2048 -validity 10000
```
Record your SHA-1 and SHA-256 fingerprints (`keytool -list -v -keystore caloriekerala-upload.jks -alias caloriekerala-upload`) and add them to **Firebase Console → Project Settings → Android App (`com.caloriekerala.app`)**, then download `google-services.json`!

### Local Signed AAB Build
```bash
export VITE_API_BASE_URL="https://YOUR_PRODUCTION_DOMAIN"
export VITE_FIREBASE_API_KEY="..."
export VITE_FIREBASE_AUTH_DOMAIN="..."
export VITE_FIREBASE_PROJECT_ID="..."
export VITE_FIREBASE_APP_ID="..."
export CK_UPLOAD_STORE_FILE="/secure/path/caloriekerala-upload.jks"
export CK_UPLOAD_STORE_PASSWORD="..."
export CK_UPLOAD_KEY_ALIAS="caloriekerala-upload"
export CK_UPLOAD_KEY_PASSWORD="..."
npm run android:bundle
```
Output bundle: `android/app/build/outputs/bundle/release/app-release.aab`.

### GitHub Actions Signed AAB Workflow (`.github/workflows/android-release.yml`)
Add these repository/environment secrets in GitHub (never in code):
- `ANDROID_UPLOAD_KEYSTORE_BASE64` (`base64 -w0 caloriekerala-upload.jks`)
- `ANDROID_UPLOAD_STORE_PASSWORD`
- `ANDROID_UPLOAD_KEY_ALIAS`
- `ANDROID_UPLOAD_KEY_PASSWORD`
- `GOOGLE_SERVICES_JSON_BASE64` (`base64 -w0 google-services.json`)
- `VITE_API_BASE_URL` (e.g. `https://api.caloriekerala.app`)
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`

Trigger **Actions → Build Signed Android Release Bundle (AAB) → Run workflow** with monotonic `version_code` and `version_name`.

---

## 3. Google Play Store Listing Draft (Ready to Copy)

- **App Name (30 chars max)**: `CalorieKerala: Meal Tracker`
- **Short Description (80 chars max)**: `Fast Kerala & Indian calorie diary, portion tracker, adaptive goals & AI coach.`
- **Full Description**:
  > CalorieKerala helps you track daily calories, protein, carbs, fat, and fiber across authentic Kerala & Indian home foods with a calm, distraction-free diary.
  >
  > **Built for Everyday Kerala & Indian Meals**
  > • Search English & Malayalam names (Appam, Noolputtu/Idiyappam, Puttu, Matta Rice, Ney Pathiri, Orotti, Avial, Thoran, Fish Curry, Kuzhalappam, Neyyappam, and more)
  > • Transparent nutrition labels showing IFCT 2017 sources, documented homemade recipe estimates, piece/bowl portions, and Unknown when nutrients aren't verified
  > • One fast Add Food button on Today, repeat meal saving, barcode lookup, and previous-day logging
  > • Optional Adaptive Calorie Targets using weekly weight check-ins with conservative guardrails
  > • Works offline first on your device; optional Google or Phone OTP sign-in for cloud sync and full JSON/CSV backup export
  > • Optional Bring-Your-Own-Key (BYOK) AI Coach supporting Gemini, OpenAI, Anthropic, and allowlisted providers
- **Category**: Health & Fitness
- **Required Public URLs (Hosted on Your Domain)**:
  - **Privacy Policy URL**: `https://YOUR_DOMAIN/privacy`
  - **Account Deletion URL**: `https://YOUR_DOMAIN/delete-account`
  - **Support Email**: Same address configured in `SUPPORT_EMAIL`
- **Screenshot Plan (Capture in Light & Dark Mode before store submission)**:
  - Phone (1080×2400 or 9:16 PNG/JPG, 4–8 images):
    1. `Today` ring summary + Breakfast/Lunch diary (Dark mode)
    2. `Today` dashboard (Light mode)
    3. `Add Food` Kerala search with Malayalam alias & portion selector (`2 small pieces`, etc.)
    4. `Goal Setup` / `Weekly Adaptive Check-In`
    5. `AI Coach` BYOK panel + `Meal Planner`
    6. `Settings` data export & privacy controls
  - Play Feature Graphic (1024×500 PNG) & 512×512 Hi-res Icon (must match `ic_launcher` brand mark).

---

## 4. Play Console Declarations Reference

1. **Health App Declaration**: Select *Nutrition and weight management* and *Activity and fitness* (steps). Clearly note general wellness informational use, non-medical scope.
2. **Data Safety Form**:
   - **Data Collected (when signed in)**: Account info (Email address / Phone number for authentication), Fitness & Health info (Food diary logs, calories/macros, body weight history, daily step counts), App activity / User-submitted feedback (only when voluntarily sent).
   - **Offline Guest Usage**: Optional; no personal account data leaves device unless user signs in, scans barcode/product via Open Food Facts, connects BYOK AI Coach, or submits feedback.
   - **Encryption**: Data encrypted in transit via HTTPS/TLS; Firebase auth tokens verified server-side.
   - **Deletion**: Both in-app account deletion and public web deletion form (`https://YOUR_DOMAIN/delete-account`) supported.
3. **Government App / Financial / News**: No.
4. **Ads Declaration**: No — app contains zero third-party ad SDKs.

---

## 5. Closed Beta Verification Path (Google Play Internal / Closed Testing)

1. Deploy production web server (`https://YOUR_DOMAIN`) with Firebase Web + Android SHA-1 credentials configured.
2. Upload signed `app-release.aab` to Play Console **Internal Testing** / **Closed Testing (alpha)** track and add disposable QA Gmail + India (+91) test phone accounts (Firebase Console test phone numbers or real test SIMs).
3. On a real Android phone installed from the Closed Testing link, complete this end-to-end QA script:
   - Install -> skip or finish Onboarding -> verify Today single green `Add Food` button.
   - Sign up / sign in with disposable Google/Phone test account; import local entry cleanly.
   - Log a Kerala dish (e.g., `Noolputtu` -> `Idiyappam` or `Ney Pathiri`), edit its portion, toggle offline mode -> add another dish -> verify *"Saved locally · Waiting to sync"* banner -> reconnect -> verify *Synced* without duplicates.
   - Verify logged diary appears identically on web browser preview signed into the same disposable account (and verify a second disposable account sees `0` items).
   - Submit test feedback (`Report incorrect food` / `Report a bug`) and verify receipt in **Settings → Owner Feedback Inbox**.
   - Export JSON & CSV backups, then test **Delete Account Permanently** and verify both server data (`404`/`empty` on new sign-in) and device data are cleared cleanly.
4. Confirm Play Console pre-launch report crashes = 0 and 12/20 closed testers (per personal Play account policy if applicable) before submitting **Open Beta / Production**!
