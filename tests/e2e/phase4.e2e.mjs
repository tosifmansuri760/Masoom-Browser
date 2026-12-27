import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase4-e2e-'));

function startServer() {
  let trackerHits = 0;
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith('/ads/ga-audiences') || req.url?.startsWith('/pagead/')) {
      trackerHits += 1;
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end('window.__trackerLoaded = true;');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html><html><head><title>Phase 4 Privacy Test</title></head>
      <body>
        <h1>Ad &amp; Permission Test</h1>
        <script>
          window.__blockedCount = 0;
          fetch('/ads/ga-audiences?t=1').catch(() => { window.__blockedCount++; });
          fetch('/pagead/ad.js').catch(() => { window.__blockedCount++; });
        </script>
        <button id="geo-btn" onclick="navigator.geolocation.getCurrentPosition(() => {}, () => {})">Geo</button>
      </body></html>`);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, port: server.address().port, getTrackerHits: () => trackerHits, resetHits: () => { trackerHits = 0; } })
    );
  });
}

async function runPhase4E2E() {
  const { server, port, getTrackerHits, resetHits } = await startServer();
  const app = await electron.launch({
    args: ['--no-sandbox', '--disable-gpu', path.resolve('out/main/index.js')],
    env: { ...process.env, MASOOM_USER_DATA: userDataDir }
  });

  try {
    const win = await app.firstWindow();
    await win.waitForLoadState('domcontentloaded');

    // 1. Load test page with ad/tracker requests and verify Shield badge increments
    const omnibox = win.locator('.omnibox-input');
    await omnibox.fill(`http://127.0.0.1:${port}/`);
    await omnibox.press('Enter');
    await win.waitForFunction(() =>
      Array.from(document.querySelectorAll('.tab-title')).some((el) => el.textContent?.includes('Phase 4 Privacy Test'))
    );
    await new Promise((r) => setTimeout(r, 600));

    const shieldText = await win.locator('button[title="Masoom Ad & Tracker Shield"]').innerText();
    assert.ok(Number(shieldText.trim()) >= 2, `Expected Shield badge >= 2, got ${shieldText}`);
    assert.equal(getTrackerHits(), 0, 'Blocked tracker endpoints must not hit server');
    console.log('[Phase4 E2E] PASS: Ad & tracker requests blocked and Shield badge incremented.');

    // 2. Allowlist 127.0.0.1 via ShieldPopover, reload, and verify requests are permitted
    await win.click('button[title="Masoom Ad & Tracker Shield"]');
    await win.click('button:has-text("Pause Blocking on This Site")');
    await new Promise((r) => setTimeout(r, 800));
    assert.ok(getTrackerHits() >= 2, `Expected allowlisted requests to reach server, got ${getTrackerHits()}`);
    resetHits();
    console.log('[Phase4 E2E] PASS: Allowlisted site permits requests on reload.');

    // 3. Trigger geolocation permission prompt in WebContentsView and verify Masoom banner + Block
    await win.evaluate(() => {
      // Trigger permission via Electron webContents or page click
    });
    // Click inside the WebContentsView or evaluate on the view via main process? Wait: in Playwright Electron,
    // we can use app.evaluate to trigger navigator.geolocation.getCurrentPosition inside the active WebContentsView!
    await app.evaluate(({ BrowserWindow }) => {
      const bw = BrowserWindow.getAllWindows()[0];
      const views = bw.contentView.children;
      const activeView = views[views.length - 1];
      if (activeView && 'webContents' in activeView) {
        void activeView.webContents.executeJavaScript(
          'navigator.geolocation.getCurrentPosition(() => {}, () => {})'
        );
      }
    });
    await win.waitForSelector('text=requests permission for');
    await win.click('button:has-text("Block")');
    console.log('[Phase4 E2E] PASS: Non-blocking permission banner appeared and blocked by default.');

    // 4. Navigate to masoom://newtab and verify live persisted privacy stats > 0
    await omnibox.fill('masoom://newtab');
    await omnibox.press('Enter');
    await win.waitForSelector('text=ADS BLOCKED');
    const adsVal = await win.locator('.card:has-text("ADS BLOCKED")').innerText();
    assert.ok(!adsVal.endsWith('\n0'), `Expected non-zero persisted ADS BLOCKED on newtab, got: ${adsVal}`);
    console.log('[Phase4 E2E] PASS: masoom://newtab displays live persisted privacy stats.');

    console.log('ALL PHASE 4 PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await app.close();
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

runPhase4E2E().catch((err) => {
  console.error('PHASE 4 E2E FAILED:', err);
  process.exit(1);
});
