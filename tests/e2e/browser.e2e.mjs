import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-e2e-'));

async function runE2E() {
  const app = await electron.launch({
    args: ['--no-sandbox', '--disable-gpu', path.resolve('out/main/index.js')],
    env: {
      ...process.env,
      MASOOM_USER_DATA: userDataDir
    }
  });

  try {
    const mainWin = await app.firstWindow();
    mainWin.on('console', (msg) => console.log('[RENDERER]', msg.type(), msg.text()));
    mainWin.on('pageerror', (err) => console.error('[RENDERER PAGEERROR]', err));
    await mainWin.waitForLoadState('domcontentloaded');
    await mainWin.waitForSelector('text=Masoom');
    await mainWin.waitForSelector('text=Your friendly private browser');
    console.log('[E2E] PASS: Main window and masoom://newtab rendered.');

    // Open Settings panel
    await mainWin.click('button[title*="Settings"]');
    await mainWin.waitForSelector('text=MASOOM CONTROL CENTER');
    await mainWin.click('button:has-text("Analytics & Live Admin")');
    await mainWin.waitForSelector('text=Analytics & Live Admin Sync');
    await mainWin.click('button:has-text("Return to Tab")');
    console.log('[E2E] PASS: Central Settings Control Center verified.');

    // Open Private Window
    const privWinPromise = app.waitForEvent('window');
    await mainWin.click('button[title*="Private Window"]');
    const privWin = await privWinPromise;
    await privWin.waitForLoadState('domcontentloaded');
    await privWin.waitForSelector('text=PRIVATE');
    await privWin.waitForSelector('text=Private Window');
    console.log('[E2E] PASS: Private Window isolated UI verified.');

    console.log('ALL PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await app.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

runE2E().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
