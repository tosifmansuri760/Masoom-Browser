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

## Live Analytics & Admin Panel (`masoom-server/` & `masoom-admin/`)

Masoom includes an optional self-hosted backend (`masoom-server/`) and Matte Graphite Admin Dashboard (`masoom-admin/`) for anonymous usage analytics (Online Now, DAU, Total Installs) and real-time Server-Sent Events (SSE) remote configuration (global themes, New Tab mascot/tagline, announcements, featured shortcuts, and feature flags).

### 1. Run `masoom-server`
```bash
cd masoom-server
cp .env.example .env   # Set ADMIN_PASSWORD and JWT_SECRET
npm install
npm run build
npm start              # Listens on http://127.0.0.1:4782
```

### 2. Run `masoom-admin`
```bash
cd masoom-admin
npm install
npm run dev            # Opens on http://localhost:4783 (proxies /api to :4782)
```

### 3. Configure Production Server URL in Masoom Browser
Open **Settings → Analytics & Live Admin** inside Masoom Browser:
- Update **Masoom Admin / Analytics Server URL** (default: `http://127.0.0.1:4782`) to your deployed `https://...` server URL and click **Save URL**.
- Users can opt out of anonymous heartbeat pings or live admin themes at any time from the same settings page.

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