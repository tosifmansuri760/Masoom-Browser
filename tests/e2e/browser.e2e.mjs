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

    // Open Settings panel & verify Server URL is NOT exposed
    await mainWin.click('button[title*="Settings"]');
    await mainWin.waitForSelector('text=MASOOM CONTROL CENTER');
    await mainWin.click('button:has-text("Analytics & Live Admin")');
    await mainWin.waitForSelector('text=Analytics & Live Admin Sync');
    const serverUrlCount = await mainWin.locator('text=Masoom Admin / Analytics Server URL').count();
    if (serverUrlCount !== 0) throw new Error('Server URL input should not be exposed in Settings');
    await mainWin.click('button:has-text("Return to Tab")');
    console.log('[E2E] PASS: Central Settings Control Center verified (Server URL hidden).');

    // Strict Category / Space Isolation: Personal (2 tabs) -> Work (1 tab) -> Fun (1 tab) -> Personal (2 tabs)
    await mainWin.click('button[title="New Tab (Ctrl/Cmd+T)"]');
    await mainWin.waitForTimeout(250);
    const personalCount = await mainWin.locator('.vtab-item').count();
    if (personalCount !== 2) throw new Error(`Expected 2 tabs in Personal, got ${personalCount}`);

    await mainWin.click('button.space-pill:has-text("Work")');
    await mainWin.waitForTimeout(300);
    const workCount = await mainWin.locator('.vtab-item').count();
    if (workCount !== 1) throw new Error(`Expected 1 isolated tab in Work, got ${workCount}`);

    await mainWin.click('button.space-pill:has-text("Fun")');
    await mainWin.waitForTimeout(300);
    const funCount = await mainWin.locator('.vtab-item').count();
    if (funCount !== 1) throw new Error(`Expected 1 isolated tab in Fun, got ${funCount}`);

    await mainWin.click('button.space-pill:has-text("Personal")');
    await mainWin.waitForTimeout(250);
    const backPersonalCount = await mainWin.locator('.vtab-item').count();
    if (backPersonalCount !== 2) throw new Error(`Expected 2 tabs back in Personal, got ${backPersonalCount}`);
    console.log('[E2E] PASS: Strict Personal / Work / Fun space tab isolation verified.');

    // One-click Black / White theme toggle
    const initialTheme = await mainWin.evaluate(() => document.documentElement.dataset.theme);
    await mainWin.click('button[data-testid="theme-toggle-btn"]');
    await mainWin.waitForTimeout(200);
    const toggledTheme = await mainWin.evaluate(() => document.documentElement.dataset.theme);
    if (toggledTheme === initialTheme) throw new Error('Theme did not toggle on Sun/Moon click');
    await mainWin.click('button[data-testid="theme-toggle-btn"]');
    await mainWin.waitForTimeout(200);
    const restoredTheme = await mainWin.evaluate(() => document.documentElement.dataset.theme);
    if (restoredTheme !== initialTheme) throw new Error('Theme did not toggle back');
    console.log('[E2E] PASS: One-click Black / White theme toggle verified.');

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
