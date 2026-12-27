import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase3-e2e-'));

function startServer() {
  const server = http.createServer((req, res) => {
    if (req.url === '/download.txt') {
      res.writeHead(200, {
        'Content-Type': 'text/plain',
        'Content-Disposition': 'attachment; filename="masoom-sample.txt"'
      });
      res.end('Masoom sample download content\n');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html><html><head><title>Phase 3 Article</title></head>
      <body>
        <h1>Phase 3 Test</h1>
        <p>First MasoomSearchTarget occurrence.</p>
        <p>Second MasoomSearchTarget occurrence.</p>
      </body></html>`);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function runPhase3E2E() {
  const { server, port } = await startServer();
  const app = await electron.launch({
    args: ['--no-sandbox', '--disable-gpu', path.resolve('out/main/index.js')],
    env: { ...process.env, MASOOM_USER_DATA: userDataDir }
  });

  try {
    const win = await app.firstWindow();
    await win.waitForLoadState('domcontentloaded');

    // 1. Navigate to article, bookmark it, verify in masoom://bookmarks, and delete it
    const omnibox = win.locator('.omnibox-input');
    await omnibox.fill(`http://127.0.0.1:${port}/article`);
    await omnibox.press('Enter');
    await win.waitForFunction(() =>
      Array.from(document.querySelectorAll('.tab-title')).some((el) => el.textContent?.includes('Phase 3 Article'))
    );

    await win.click('button[title="Bookmark this page (Ctrl/Cmd+D)"]');
    await win.waitForSelector('text=Bookmark Saved');
    await win.click('button:has-text("Open Bookmarks Manager")');
    await win.waitForSelector('text=Phase 3 Article');
    await win.click('button:has-text("Delete")');
    await win.waitForSelector('text=No bookmarks found.');
    console.log('[Phase3 E2E] PASS: Bookmark added, verified in masoom://bookmarks, and deleted.');

    // 2. Trigger file download and verify completion in masoom://downloads
    await omnibox.fill(`http://127.0.0.1:${port}/download.txt`);
    await omnibox.press('Enter');
    await new Promise((r) => setTimeout(r, 800));
    await omnibox.fill('masoom://downloads');
    await omnibox.press('Enter');
    await win.waitForSelector('text=masoom-sample.txt');
    await win.waitForSelector('text=COMPLETED');
    console.log('[Phase3 E2E] PASS: Download triggered and verified COMPLETED in masoom://downloads.');

    // 3. Find-in-Page: navigate back to article, open FindBar, verify match count, close with Escape
    await omnibox.fill(`http://127.0.0.1:${port}/article`);
    await omnibox.press('Enter');
    await win.waitForFunction(() =>
      Array.from(document.querySelectorAll('.tab-title')).some((el) => el.textContent?.includes('Phase 3 Article'))
    );
    await win.keyboard.press('Control+f');
    const findInput = win.locator('input[placeholder="Find in page..."]');
    await findInput.waitFor({ state: 'visible' });
    await findInput.fill('MasoomSearchTarget');
    await win.waitForFunction(() => document.body.innerText.includes('/ 2'));
    await findInput.press('Escape');
    await findInput.waitFor({ state: 'hidden' });
    console.log('[Phase3 E2E] PASS: Find-in-Page matched 2 occurrences and closed on Escape.');

    // 4. Unreachable domain -> Custom Error Page with Retry button
    await omnibox.fill('http://127.0.0.1:1/unreachable');
    await omnibox.press('Enter');
    await win.waitForSelector('button:has-text("Retry")');
    const retryVisible = await win.locator('button:has-text("Retry")').isVisible();
    assert.equal(retryVisible, true);
    console.log('[Phase3 E2E] PASS: Custom Masoom Error Page rendered with Retry button.');

    console.log('ALL PHASE 3 PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await app.close();
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
    // Clean up downloaded sample file if present
    const dlSample = path.join(os.homedir(), 'Downloads', 'masoom-sample.txt');
    if (fs.existsSync(dlSample)) fs.unlinkSync(dlSample);
  }
}

runPhase3E2E().catch((err) => {
  console.error('PHASE 3 E2E FAILED:', err);
  process.exit(1);
});
