import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase5-e2e-'));

function startServer() {
  let hits = 0;
  const server = http.createServer((_req, res) => {
    hits += 1;
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><head><title>Private Page</title></head><body><h1>Secret</h1></body></html>');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, port: server.address().port, getHits: () => hits, resetHits: () => { hits = 0; } })
    );
  });
}

async function runPhase5E2E() {
  const { server, port, getHits, resetHits } = await startServer();
  const app = await electron.launch({
    args: ['--no-sandbox', '--disable-gpu', path.resolve('out/main/index.js')],
    env: { ...process.env, MASOOM_USER_DATA: userDataDir }
  });

  try {
    const mainWin = await app.firstWindow();
    await mainWin.waitForLoadState('domcontentloaded');
    await mainWin.waitForSelector('text=Masoom');

    // 1. Open Private Window, verify masoom://private-newtab & zero history persistence
    const privPromise = app.waitForEvent('window', (w) => w.url().includes('mode=private'));
    await mainWin.click('button[title="Open New Private Window"]');
    const privWin = await privPromise;
    await privWin.waitForLoadState('domcontentloaded');
    await privWin.waitForSelector('text=PRIVATE');
    await privWin.waitForSelector('text=What Masoom Protects in This Window');

    const privOmnibox = privWin.locator('.omnibox-input');
    await privOmnibox.fill(`http://127.0.0.1:${port}/`);
    await privOmnibox.press('Enter');
    await privWin.waitForFunction(() =>
      Array.from(document.querySelectorAll('.tab-title')).some((el) => el.textContent?.includes('Private Page'))
    );
    await privWin.close();

    const historyCount = await mainWin.evaluate(async () => (await window.masoomAPI.getHistory()).length);
    assert.equal(historyCount, 0, 'Private Window navigation must never persist to normal history');
    console.log('[Phase5 E2E] PASS: Private Window isolation and zero-history persistence verified.');

    // 2. Open Private Window with Tor, verify masoom://tor-newtab, socks5h proxy binding, and fail-closed ErrorPage
    resetHits();
    const torPromise = app.waitForEvent('window', (w) => w.url().includes('mode=tor'));
    await mainWin.click('button[title="Open New Private Window with Tor"]');
    const torWin = await torPromise;
    await torWin.waitForLoadState('domcontentloaded');
    await torWin.waitForSelector('text=TOR PRIVATE');
    await torWin.waitForSelector('text=Tor Network Bootstrap');
    await torWin.waitForSelector('text=Honest Privacy Disclaimer');

    // Verify Tor session proxy resolves to SOCKS5 127.0.0.1:<port>
    const resolvedProxy = await app.evaluate(async ({ webContents }) => {
      const proxies = await Promise.all(
        webContents.getAllWebContents().map((wc) => wc.session.resolveProxy('https://check.torproject.org'))
      );
      return proxies.find((p) => p.includes('SOCKS5 127.0.0.1:')) ?? proxies.join('; ');
    });
    assert.ok(resolvedProxy.includes('SOCKS5 127.0.0.1:'), `Expected SOCKS5 proxy, got: ${resolvedProxy}`);
    console.log('[Phase5 E2E] PASS: Tor window proxy bound to', resolvedProxy);

    // Attempt navigation while Tor is disconnected -> must fail closed and render Tor Error Page
    const torOmnibox = torWin.locator('.omnibox-input');
    await torOmnibox.fill(`http://127.0.0.1:${port}/should-fail-closed`);
    await torOmnibox.press('Enter');
    await torWin.waitForSelector('text=Tor Circuit Unavailable (Fail-Closed)');
    assert.equal(getHits(), 0, 'Tor Window must fail closed and never leak clearnet requests');
    console.log('[Phase5 E2E] PASS: Tor fail-closed Error Page displayed with 0 clearnet leaks.');

    console.log('ALL PHASE 5 PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await app.close();
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

runPhase5E2E().catch((err) => {
  console.error('PHASE 5 E2E FAILED:', err);
  process.exit(1);
});
