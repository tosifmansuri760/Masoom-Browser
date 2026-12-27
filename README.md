# Masoom Browser

**Masoom** is a privacy-first, Chromium-powered desktop web browser built with **Electron**, **TypeScript (strict mode)**, **React 18**, **SQLite (`better-sqlite3`)**, and **`@ghostery/adblocker-electron`**. It uses Chromium's `WebContentsView` architecture with strict process isolation, built-in network & cosmetic ad-blocking, ephemeral Private Mode, and bundled Tor Expert Bundle routing.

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

### Core Browsing
- **Tab Management:** Create, close, duplicate, pin, drag-to-reorder, mute, and restore recently closed tabs (`Ctrl/Cmd+Shift+T`), with hover URL previews, duplicate tab badges, and automatic RAM-saving suspension for inactive tabs.
- **Omnibox & Controls:** Smart URL vs. search query detection, history/bookmark autocomplete, page zoom, find-in-page (`Ctrl/Cmd+F`), fullscreen (`F11`), DevTools (`F12`), Print (`Ctrl/Cmd+P`), Save as PDF, and distraction-free **Reader Mode** (`@mozilla/readability`).
- **Managers & Persistence:** Versioned SQLite migrations (`better-sqlite3`) for Settings, Bookmarks (with folders), Normal-mode History, Downloads (pause, resume, cancel, retry, show in folder), Permissions, and Session Restore.
- **Custom New Tab (`masoom://newtab`):** Masoom SVG logo, search bar, live clock, editable quick-access shortcuts, top sites, custom background support, and real blocked-ad/tracker/bandwidth statistics.

### Private Mode & Bundled Tor
1. **Standard Private Window (`Ctrl/Cmd+Shift+N`):** Non-persistent in-memory partition (`private-<id>`, `{ cache: false }`) that never writes history, cookies, cache, or form data to SQLite or disk and destroys session data on close.
2. **Private Window with Tor (`Ctrl/Cmd+Alt+N`):**
   - Uses Tor Expert Bundle binaries in `resources/tor/` (fetchable via `npm run fetch-tor`) or a system/external Tor client.
   - Streams 0–100% bootstrap progress to the UI, supports **New Identity** (`SIGNAL NEWNYM` via ControlPort), Tor bridges, and automatic reconnection.
   - Enforces **fail-closed** SOCKS5 proxy routing + `webRequest` blocking if Tor disconnects (**never silently falls back to clearnet**) and disables non-proxied WebRTC UDP.
   - **Privacy Limitations:** Tor reduces network traceability and hides your IP address from destination sites, but slows browsing and does **not** protect against account logins, behavioral tracking, or advanced browser fingerprinting.

### Ad Blocker, Privacy Suite & Extensions
- **Network & Cosmetic Blocking:** `@ghostery/adblocker-electron` with bundled EasyList/EasyPrivacy baseline (`resources/filter-lists/baseline.txt`), list updater, custom rules, per-site allowlists, and an interactive **Element Picker**.
- **Advanced Privacy:** HTTPS-first upgrades, third-party cookie blocking, URL tracking parameter stripping (`utm_*`, `fbclid`, `gclid`, etc.), and Clear Browsing Data dialog.
- **Extensions:** Unpacked Chromium extension loader (Developer Mode) with permission inspection and enable/disable/remove controls. *(Note: Electron supports a subset of `chrome.*` extension APIs and does not provide full Chrome Web Store parity.)*

---

## Setup, Build & Packaging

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

### Fetch Tor Expert Bundle (Optional for Bundled Distribution)
```bash
npm run fetch-tor           # Current platform
npm run fetch-tor win32     # Windows x64
npm run fetch-tor darwin    # macOS x64
npm run fetch-tor linux     # Linux x64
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

## Automated Tests & Licensing

```bash
npm run typecheck         # Strict TypeScript check
npm run lint              # ESLint check across src and tests
npm test                  # Vitest unit tests (security guards, Zod IPC, Tor fail-closed, Adblocker, Phase 6-7)
npm run test:e2e          # Playwright Electron E2E tests
npm run generate:licenses # Regenerate THIRD_PARTY_LICENSES.md from package.json
```

See [LICENSE](LICENSE) and [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) (also viewable in `masoom://settings` -> Reset & About Masoom).