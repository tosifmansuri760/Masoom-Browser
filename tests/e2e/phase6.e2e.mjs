import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

async function launchApp(userDataDir) {
  const app = await electron.launch({
    args: ['.', '--no-sandbox', '--disable-gpu'],
    env: {
      ...process.env,
      MASOOM_USER_DATA: userDataDir
    }
  });
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await win.waitForSelector('.omnibox-input');
  return { app, win };
}

async function runPhase6E2E() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase6-e2e-'));
  const extDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-ext-e2e-'));
  fs.writeFileSync(
    path.join(extDir, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Masoom E2E Extension',
      version: '1.0.0',
      description: 'Minimal test extension for Phase 6 E2E',
      permissions: ['storage', 'tabs']
    })
  );

  let session1 = await launchApp(userDataDir);
  try {
    // 1. Open Settings, change theme, search engine, and suspension timeout
    const omnibox = session1.win.locator('.omnibox-input');
    await omnibox.fill('masoom://settings');
    await omnibox.press('Enter');
    await session1.win.waitForSelector('text=MASOOM CONTROL CENTER');

    // Change search engine to Brave
    await session1.win.locator('select').first().selectOption('brave');

    // Switch to Appearance & change theme to light
    await session1.win.click('button:has-text("Appearance & New Tab")');
    await session1.win.locator('select').first().selectOption('light');

    // Switch to Performance & change suspension timeout to 30 minutes
    await session1.win.click('button:has-text("Performance")');
    await session1.win.locator('select').first().selectOption('30');

    // Close app cleanly
    await session1.app.close();

    // 2. Restart app and verify all settings persisted
    const session2 = await launchApp(userDataDir);
    try {
      const omnibox2 = session2.win.locator('.omnibox-input');
      await omnibox2.fill('masoom://settings');
      await omnibox2.press('Enter');
      await session2.win.waitForSelector('text=MASOOM CONTROL CENTER');

      const searchVal = await session2.win.locator('select').first().inputValue();
      assert.equal(searchVal, 'brave', 'Search engine should persist across restart');

      await session2.win.click('button:has-text("Appearance & New Tab")');
      const themeVal = await session2.win.locator('select').first().inputValue();
      assert.equal(themeVal, 'light', 'Theme should persist across restart');

      await session2.win.click('button:has-text("Performance")');
      const suspVal = await session2.win.locator('select').first().inputValue();
      assert.equal(suspVal, '30', 'Suspension timeout should persist across restart');
      console.log('[Phase6 E2E] PASS: Settings persisted across app restart.');

      // 3. Load minimal unpacked extension in Developer Mode, verify permissions, disable, and remove
      await session2.win.click('button:has-text("Return to Tab")');
      await omnibox2.fill('masoom://extensions');
      await omnibox2.press('Enter');
      await session2.win.waitForSelector('text=Electron Extension API Limitations');

      // Enable Developer Mode
      await session2.win.locator('input[type="checkbox"]').first().check();
      await session2.win.fill('input[placeholder*="manifest.json"]', extDir);
      await session2.win.click('button:has-text("Load Path")');

      await session2.win.waitForSelector('text=Masoom E2E Extension');
      await session2.win.waitForSelector('text=storage');
      await session2.win.waitForSelector('text=tabs');

      // Disable extension
      await session2.win.click('button:has-text("Disable")');
      await session2.win.waitForSelector('button:has-text("Enable")');

      // Remove extension
      await session2.win.click('button:has-text("Remove")');
      await session2.win.waitForSelector('text=No extensions installed.');
      console.log('[Phase6 E2E] PASS: Unpacked extension loaded, inspected, disabled, and removed.');

      // 4. Trigger Reset Settings and verify defaults are restored
      await omnibox2.fill('masoom://settings');
      await omnibox2.press('Enter');
      await session2.win.click('button:has-text("Reset & About Masoom")');
      await session2.win.click('button:has-text("Reset All Settings to Defaults")');
      await session2.win.click('button:has-text("Confirm Reset")');

      await session2.win.click('button:has-text("General & Search")');
      const resetSearchVal = await session2.win.locator('select').first().inputValue();
      assert.equal(resetSearchVal, 'duckduckgo', 'Search engine should reset to duckduckgo');
      console.log('[Phase6 E2E] PASS: Reset Settings to Defaults verified.');
      console.log('ALL PHASE 6 PLAYWRIGHT E2E TESTS PASSED');
    } finally {
      await session2.app.close();
    }
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(extDir, { recursive: true, force: true });
  }
}

runPhase6E2E().catch((err) => {
  console.error('PHASE 6 E2E FAILED:', err);
  process.exit(1);
});
