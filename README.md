# Masoom Browser

**Masoom** is a privacy-first, Chromium-powered desktop web browser built with **Electron**, **TypeScript (strict mode)**, **React 18**, **SQLite (`better-sqlite3`)**, and **`@ghostery/adblocker-electron`**. It uses Chromium's `WebContentsView` architecture with strict process isolation, a flat **Matte Graphite Sidebar** UI, built-in network & cosmetic ad-blocking, ephemeral Private Mode, and optional live remote configuration & anonymous analytics.

Masoom ships strictly under the **Masoom** name and includes no Google-branded components, proprietary Google APIs, or Chrome trademarks (see [`NOTICE`](NOTICE)).

---

## Architecture & Security

- **Process & Context Isolation:** `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false` on all renderers and `WebContentsView` instances.
- **Strict Separation:** Browser chrome UI runs in React inside the outer `BrowserWindow`, completely isolated from untrusted web pages inside `WebContentsView`.
- **Zod-Validated IPC:** Minimal typed APIs exposed via `contextBridge` (`src/preload/index.ts`), with every IPC payload validated via `zod` schemas (`src/shared/schemas.ts`) in the main process.
- **Navigation & TLS Guards:** Blocks unauthorized `file://` access from remote origins, prompts for user confirmation before handing off external protocols (`mailto:`, `magnet:`, `tel:`), and never auto-bypasses SSL/TLS certificate errors.
- **Permissions:** Dangerous permissions (`camera`, `microphone`, `geolocation`, `notifications`, `clipboard-read`, `usb`, `hid`, `media`) are denied by default and prompt per origin.

---

## Features

### Matte Graphite Sidebar UI & Productivity
- **Collapsible Left Vertical Sidebar (Default):** Flat `#141517` / `#1C1E21` Matte Graphite workspace with compact Omnibox, vertical tabs, **Spaces** (*Personal*, *Work*, *Fun*), and a layout toggle in Settings to switch back to Classic Top Tabs.
- **Theme Presets:** Matte Graphite, Crisp Light (`#F8F8F7`), Warm Espresso, Nordic Slate, and System Auto.
- **Split View:** Tile two `WebContentsView` tabs side-by-side with a draggable divider.
- **Command Palette (`Ctrl/Cmd+K`):** Spotlight modal to switch tabs, navigate, toggle Split View, collapse the sidebar, switch themes, or toggle Vibe Mode.
- **Vibe / Focus Mode:** Built-in Web Audio API ambient sound generator (Rain, Lo-Fi Hum, White Noise).
- **Custom New Tab (`masoom://newtab`):** Original non-copyright cartoon Explorer Mascot illustration, circular Masoom logo, live clock, editable shortcuts, and understated real-time privacy stats footer.

### Core Browsing & Private Mode
- **Tab Management:** Create, close, duplicate, pin, drag-to-reorder, mute, and restore recently closed tabs (`Ctrl/Cmd+Shift+T`), with hover URL previews, duplicate tab badges, and automatic RAM-saving suspension for inactive tabs.
- **Omnibox & Controls:** Smart URL vs. search query detection, history/bookmark autocomplete, page zoom, find-in-page (`Ctrl/Cmd+F`), fullscreen (`F11`), DevTools (`F12`), Print (`Ctrl/Cmd+P`), Save as PDF, and distraction-free **Reader Mode** (`@mozilla/readability`).
- **Managers & Persistence:** Versioned SQLite migrations (`better-sqlite3`) for Settings, Bookmarks (with folders), Normal-mode History, Downloads (pause, resume, cancel, retry, show in folder), Permissions, and Session Restore.
- **Standard Private Window (`Ctrl/Cmd+Shift+N`):** Non-persistent in-memory partition (`masoom-private-<id>`, `{ cache: false }`) that never writes history, cookies, cache, or form data to SQLite or disk and destroys session data on close.

### Ad Blocker, Privacy Suite & Extensions
- **Network & Cosmetic Blocking:** `@ghostery/adblocker-electron` with bundled EasyList/EasyPrivacy baseline (`resources/filter-lists/baseline.txt`), list updater, custom rules, per-site allowlists, and an interactive **Element Picker**.
- **Advanced Privacy:** HTTPS-first upgrades, third-party cookie blocking, URL tracking parameter stripping (`utm_*`, `fbclid`, `gclid`, etc.), and Clear Browsing Data dialog.
- **Extensions:** Unpacked Chromium extension loader (Developer Mode) with permission inspection and enable/disable/remove controls. *(Note: Electron supports a subset of `chrome.*` extension APIs and does not provide full Chrome Web Store parity.)*

---

## Setup, Build & Packaging (Desktop Browser)

### Prerequisites
- **Node.js** 20+ and **npm**
- C/C++ build tools for `better-sqlite3` native compilation (Visual Studio Build Tools on Windows, Xcode CLT on macOS, `build-essential` on Linux)

### Install & Run
```bash
npm install
npm run rebuild
npm run build
npm start
```

### Package Installers
```bash
npm run pack         # Unpacked directory in dist/
npm run pack:win     # Windows unpacked directory in dist/
npm run build:win    # Windows NSIS (.exe) & Portable
npm run build:mac    # macOS (.dmg & .zip)
npm run build:linux  # Linux (.AppImage & .deb)
```

---

## Live Analytics, Netlify Backend & Standalone `Masoom Admin.exe`

Masoom includes a **Netlify Serverless Backend** (`netlify/functions/` + Postgres/Neon + Netlify Blobs) and a **Standalone Desktop Admin App** (`masoom-admin/`, packaged as **`Masoom Admin.exe`**) with an embedded silent local fallback server for offline testing.

### 1. Deploy the Netlify Serverless Backend
1. Create a free Postgres database (e.g. Neon) and copy its connection string (`DATABASE_URL`).
2. Deploy this repository to **Netlify** (configured automatically by `netlify.toml`, routing `/api/*` to `netlify/functions/api`).
3. Set these **Environment Variables** in Netlify Site Settings:
   - `DATABASE_URL` — your Postgres/Neon connection string
   - `ADMIN_PASSWORD` — your Admin login password
   - `JWT_SECRET` — a long random secret string

### 2. Build `Masoom Admin.exe` & `Masoom Setup.exe` with Baked-In Server URL
Set `VITE_MASOOM_SERVER_URL` to your deployed Netlify URL when building so both apps auto-connect with zero terminal commands:
```bash
VITE_MASOOM_SERVER_URL=https://your-site.netlify.app npm run build:win
cd masoom-admin
VITE_MASOOM_SERVER_URL=https://your-site.netlify.app npm run build:admin-exe
```
- **Offline Testing:** If no external server is running, `Masoom Admin.exe` automatically starts a silent local fallback server on `http://127.0.0.1:4782` (default password: `masoom-admin-change-me`).

### 3. Rolling Out Updates via GitHub Releases
1. Build or upload `Masoom.Setup.<version>.exe` to a **GitHub Release** on your repository.
2. Copy the direct HTTPS download URL of the `.exe` asset (e.g., `https://github.com/<owner>/<repo>/releases/download/v2.3.0/Masoom.Setup.2.3.0.exe`).
3. Open **`Masoom Admin.exe` → Software Updates**, paste the **Version**, optional **Min Required Version** / **SHA-256**, and the **Direct HTTPS `.exe` URL**, then click **Rollout Update**.
4. Running Masoom Browsers detect the update automatically, download it inside Electron with live progress + SHA-256 verification, and prompt **Restart & Install**.

---

## Automated Tests & Licensing

```bash
npm run typecheck         # Strict TypeScript check
npm run lint              # ESLint check across src and tests
npm test                  # Vitest unit tests (security guards, Zod IPC, Adblocker, Analytics, RemoteConfig)
npm run test:e2e          # Playwright + Electron E2E tests
npm run generate:licenses # Regenerate THIRD_PARTY_LICENSES.md
```

See [`LICENSE`](LICENSE) and [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) for full open-source license details.