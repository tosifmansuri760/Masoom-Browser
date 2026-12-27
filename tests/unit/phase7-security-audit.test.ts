import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isExternalProtocol, isSafeNavigationUrl } from '../../src/main/security/guards';
import { CustomSearchEngineSchema, TabNavigateSchema, TorBridgeLineSchema } from '../../src/shared/schemas';

describe('Phase 7 Security, CSP & Licensing Audit', () => {
  it('enforces safe navigation URLs and external protocol detection', () => {
    expect(isSafeNavigationUrl('https://example.com')).toBe(true);
    expect(isSafeNavigationUrl('masoom://settings')).toBe(true);
    expect(isSafeNavigationUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeNavigationUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeNavigationUrl('data:text/html,<script>alert(1)</script>')).toBe(false);

    expect(isExternalProtocol('mailto:user@example.com')).toBe(true);
    expect(isExternalProtocol('magnet:?xt=urn:btih:1234')).toBe(true);
    expect(isExternalProtocol('https://example.com')).toBe(false);
  });

  it('rejects oversized or injected IPC payloads via Zod', () => {
    expect(TabNavigateSchema.safeParse({ windowId: 1, input: 'a'.repeat(4097) }).success).toBe(false);
    expect(TorBridgeLineSchema.safeParse('obfs4 1.2.3.4:443 ABC\r\nSocksPort 0').success).toBe(false);
    expect(
      CustomSearchEngineSchema.safeParse({
        id: 'x',
        name: 'Bad',
        queryUrl: 'file:///etc/passwd?q=%s'
      }).success
    ).toBe(false);
  });

  it('enforces strict CSP in renderer index.html', () => {
    const html = fs.readFileSync(path.resolve('src/renderer/index.html'), 'utf8');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
  });

  it('includes LICENSE, THIRD_PARTY_LICENSES.md, and electron-builder.yml', () => {
    expect(fs.existsSync(path.resolve('LICENSE'))).toBe(true);
    const licenses = fs.readFileSync(path.resolve('THIRD_PARTY_LICENSES.md'), 'utf8');
    expect(licenses).toContain('Electron');
    expect(licenses).toContain('Chromium');
    expect(licenses).toContain('Tor Project');
    expect(licenses).toContain('EasyList');

    const builderYml = fs.readFileSync(path.resolve('electron-builder.yml'), 'utf8');
    expect(builderYml).toContain('appId: com.masoom.browser');
    expect(builderYml).toContain('extraResources:');
    expect(builderYml).toContain('filter-lists');
  });
});
