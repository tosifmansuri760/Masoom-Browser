import { describe, expect, it } from 'vitest';
import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { RequestHardener, stripTrackingParams } from '../../src/main/privacy/RequestHardener';

describe('Phase 4 AdBlockEngine & EasyList/EasyPrivacy baseline', () => {
  it('blocks known ad and tracker URLs from bundled EasyList and EasyPrivacy', () => {
    const easyList = fs.readFileSync(path.resolve('resources/filter-lists/easylist.txt'), 'utf8');
    const easyPrivacy = fs.readFileSync(path.resolve('resources/filter-lists/easyprivacy.txt'), 'utf8');
    const engine = ElectronBlocker.parse(`${easyList}\n${easyPrivacy}`, { enableCompression: false });

    const adMatch = engine.match(
      Request.fromRawDetails({
        url: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
        sourceUrl: 'https://news.example.com',
        type: 'script'
      })
    );
    expect(adMatch.match).toBe(true);

    const trackerMatch = engine.match(
      Request.fromRawDetails({
        url: 'https://www.google-analytics.com/analytics.js',
        sourceUrl: 'https://news.example.com',
        type: 'script'
      })
    );
    expect(trackerMatch.match).toBe(true);
  });
});

describe('Phase 4 RequestHardener', () => {
  it('strips utm_*, fbclid, and gclid while preserving legitimate query parameters', () => {
    const out = stripTrackingParams(
      'https://shop.example.com/item?sku=99&utm_source=newsletter&utm_custom=1&fbclid=fb123&gclid=g456&sort=asc'
    );
    expect(out).toBe('https://shop.example.com/item?sku=99&sort=asc');
  });

  it('upgrades HTTP to HTTPS and supports proceed-once bypass', () => {
    const hardener = new RequestHardener();
    const res = hardener.hardenTopLevelRequest('http://example.com/path?utm_source=x', DEFAULT_SETTINGS);
    expect(res?.redirectURL).toBe('https://example.com/path');
    expect(hardener.consumeUpgradedFallback('https://example.com/path')).toBe('http://example.com/path');

    hardener.allowHttpOnce('http://example.com/path');
    expect(hardener.hardenTopLevelRequest('http://example.com/path', DEFAULT_SETTINGS)).toBeNull();
  });
});
