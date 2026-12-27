import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

function startTestServers() {
  const httpServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><title>Untrusted Page</title></head><body><h1>Sandbox Check</h1></body></html>');
  });

  const tmpCertDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-cert-'));
  const keyPath = path.join(tmpCertDir, 'key.pem');
  const certPath = path.join(tmpCertDir, 'cert.pem');
  execFileSync('openssl', [
    'req',
    '-x509',
    '-newkey',
    'ec',
    '-pkeyopt',
    'ec_paramgen_curve:prime256v1',
    '-keyout',
    keyPath,
    '-out',
    certPath,
    '-days',
    '1',
    '-nodes',
    '-subj',
    '/CN=localhost'
  ]);

  const httpsServer = https.createServer(
    { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
    (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<h1>Should Never Load</h1>');
    }
  );

  return new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const httpPort = httpServer.address().port;
      httpsServer.listen(0, '127.0.0.1', () => {
        const httpsPort = httpsServer.address().port;
        resolve({
          httpPort,
          httpsPort,
          close: () => {
            httpServer.closeAllConnections?.();
            httpsServer.closeAllConnections?.();
            httpServer.close();
            httpsServer.close();
            fs.rmSync(tmpCertDir, { recursive: true, force: true });
          }
        });
      });
    });
  });
}

async function runPhase7E2E() {
  const servers = await startTestServers();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-phase7-e2e-'));

  const app = await electron.launch({
    args: ['.', '--no-sandbox', '--disable-gpu'],
    env: {
      ...process.env,
      MASOOM_USER_DATA: userDataDir
    }
  });

  try {
    const win = await app.firstWindow();
    await win.waitForLoadState('domcontentloaded');
    await win.waitForSelector('.omnibox-input');

    const navigate = async (url) => {
      await win.evaluate((targetUrl) => window.masoomAPI.navigate(1, targetUrl), url);
    };

    // 1. Verify WebContentsView renderer isolation (no require, process, or masoomAPI)
    const omnibox = win.locator('.omnibox-input');
    await navigate(`http://127.0.0.1:${servers.httpPort}/`);
    await win.waitForTimeout(800);

    const isolation = await app.evaluate(async ({ webContents }) => {
      const target = webContents
        .getAllWebContents()
        .find((wc) => wc.getURL().startsWith('http://127.0.0.1:'));
      if (!target) return null;
      return target.executeJavaScript(
        '({ hasRequire: typeof window.require !== "undefined", hasProcess: typeof window.process !== "undefined", hasMasoomAPI: typeof window.masoomAPI !== "undefined" })'
      );
    });
    assert.ok(isolation, 'Expected untrusted HTTP WebContentsView to be loaded');
    assert.equal(isolation.hasRequire, false, 'window.require must be undefined in untrusted WebContentsView');
    assert.equal(isolation.hasProcess, false, 'window.process must be undefined in untrusted WebContentsView');
    assert.equal(isolation.hasMasoomAPI, false, 'window.masoomAPI must be undefined in untrusted WebContentsView');
    console.log('[Phase7 E2E] PASS: Untrusted WebContentsView isolation verified.');

    // 2. Verify SSL/TLS self-signed certificate is never auto-bypassed
    await navigate(`https://127.0.0.1:${servers.httpsPort}/`);
    await win.waitForSelector('text=Untrusted Security Certificate', { timeout: 6000 });
    console.log('[Phase7 E2E] PASS: SSL/TLS certificate error blocked and warning page rendered.');

    // 3. Trigger tab crash (render-process-gone) on an HTTP tab and verify custom Crash Recovery page
    await navigate(`http://127.0.0.1:${servers.httpPort}/`);
    await win.waitForTimeout(600);
    await app.evaluate(({ webContents }) => {
      const target = webContents
        .getAllWebContents()
        .find((wc) => wc.getURL().startsWith('http://127.0.0.1:'));
      target?.forcefullyCrashRenderer();
    });
    await win.waitForSelector('text=Tab Crashed', { timeout: 10000 });
    console.log('[Phase7 E2E] PASS: Tab crash recovery page rendered without crashing main window.');

    // 4. Verify Third-Party Licenses viewer in masoom://settings -> About Masoom
    await win.click('button[title*="Settings"]');
    await win.click('button:has-text("Reset & About Masoom")');
    await win.click('button:has-text("Third-Party Licenses")');
    await win.waitForSelector('text=Tor Project (Tor Expert Bundle)', { timeout: 10000 });
    console.log('[Phase7 E2E] PASS: Third-Party Licenses viewer verified.');

    console.log('ALL PHASE 7 PLAYWRIGHT E2E TESTS PASSED');
  } finally {
    await Promise.race([app.close(), new Promise((r) => setTimeout(r, 4000))]);
    servers.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

runPhase7E2E()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('PHASE 7 E2E FAILED:', err);
    process.exit(1);
  });
