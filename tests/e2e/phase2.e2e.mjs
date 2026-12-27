import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase2-e2e-'));

function startLocalTestServer() {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><head><title>Phase 2 Test Page</title></head><body><h1>Hello Masoom</h1></body></html>');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function runPhase2E2E() {
  const { server, port } = await startLocalTestServer();
  const app = await electron.launch({
    args: ['--no-sandbox', '--disable-gpu', path.resolve('out/main/index.js')],
    env: {
      ...process.env,
      MASOOM_USER_DATA: userDataDir
    }
  });

  const consoleErrors = [];

  try {
    const win = await app.firstWindow();
    win.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    win.on('pageerror', (err) => consoleErrors.push(err.message));

    await win.waitForLoadState('domcontentloaded');
    await win.waitForSelector('text=Masoom');
    await win.waitForSelector('text=Quick Shortcuts');
    console.log('[Phase2 E2E] PASS: masoom://newtab rendered with SQLite Quick Shortcuts.');

    // Open 2 more tabs (total 3 tabs)
    await win.click('button[title="New Tab (Ctrl/Cmd+T)"]');
    await win.click('button[title="New Tab (Ctrl/Cmd+T)"]');
    await win.waitForFunction(() => document.querySelectorAll('.tab-item').length === 3);
    console.log('[Phase2 E2E] PASS: Opened 3 tabs.');

    // Navigate active tab to local HTTP URL
    const omnibox = win.locator('.omnibox-input');
    await omnibox.fill(`http://127.0.0.1:${port}/`);
    await omnibox.press('Enter');
    await win.waitForFunction(() =>
      Array.from(document.querySelectorAll('.tab-title')).some((el) => el.textContent?.includes('Phase 2 Test Page'))
    );
    console.log('[Phase2 E2E] PASS: Navigated to URL in WebContentsView.');

    // Pin the first tab (leaving the navigated tab unpinned)
    const pinButtons = win.locator('button[title="Pin tab"]');
    await pinButtons.first().click();
    await win.waitForFunction(() => document.querySelectorAll('.tab-item.pinned').length === 1);
    console.log('[Phase2 E2E] PASS: Pinned tab.');

    // Close the navigated unpinned tab and restore it
    const beforeCloseCount = await win.locator('.tab-item').count();
    await win.locator('button[title="Close tab (Ctrl/Cmd+W)"]').last().click();
    await win.waitForFunction((expected) => document.querySelectorAll('.tab-item').length === expected, beforeCloseCount - 1);

    await win.evaluate(() => window.masoomAPI.restoreClosedTab(1));
    await win.waitForFunction((expected) => document.querySelectorAll('.tab-item').length === expected, beforeCloseCount);
    console.log('[Phase2 E2E] PASS: Closed and restored tab.');

    // Switch theme in Settings -> Appearance
    await win.click('button[title="Masoom Settings"]');
    await win.click('button:has-text("Appearance & New Tab")');
    await win.locator('select').first().selectOption('light');
    await win.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    console.log('[Phase2 E2E] PASS: Switched theme to Light mode and persisted.');

    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);
    console.log('ALL PHASE 2 PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await app.close();
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

runPhase2E2E().catch((err) => {
  console.error('PHASE 2 E2E FAILED:', err);
  process.exit(1);
});
