import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MasoomDatabase } from '../../src/main/database/db';
import {
  compareSemver,
  evaluateRelease,
  verifyFileSha256
} from '../../src/main/updater/AppUpdater';
import type { AppReleaseConfig } from '../../src/shared/types';

describe('AppUpdater Semver, HTTPS, SHA-256 & Banner Dismissal', () => {
  it('compares semver and evaluates optional vs mandatory releases', () => {
    expect(compareSemver('2.0.0', '2.1.0')).toBe(-1);
    expect(compareSemver('2.2.0', '2.2.0')).toBe(0);
    expect(compareSemver('2.3.0', '2.2.0')).toBe(1);

    const release: AppReleaseConfig = {
      latestVersion: '2.3.0',
      minRequiredVersion: '2.1.0',
      releaseNotes: 'New features',
      downloadUrl: 'https://github.com/tosifmansuri760/Masoom-Browser/releases/download/v2.3.0/Masoom.Setup.2.3.0.exe',
      targetPlatforms: ['windows'],
      rolloutEnabled: true,
      publishedAt: Date.now()
    };

    expect(evaluateRelease('2.2.0', 'win32', release)).toEqual({ available: true, mandatory: false });
    expect(evaluateRelease('2.0.0', 'win32', release)).toEqual({ available: true, mandatory: true });
    expect(evaluateRelease('2.3.0', 'win32', release)).toEqual({ available: false, mandatory: false });
    expect(evaluateRelease('2.0.0', 'darwin', release)).toEqual({ available: false, mandatory: false });
    expect(
      evaluateRelease('2.0.0', 'win32', {
        ...release,
        downloadUrl: 'http://not-https.example/Masoom.exe'
      })
    ).toEqual({ available: false, mandatory: false });
  });

  it('verifies SHA-256 checksums accurately', async () => {
    const tmpFile = path.join(os.tmpdir(), `masoom-sha-test-${Date.now()}.bin`);
    const payload = Buffer.from('masoom-installer-binary-content');
    fs.writeFileSync(tmpFile, payload);
    const expected = crypto.createHash('sha256').update(payload).digest('hex');

    try {
      expect(await verifyFileSha256(tmpFile, expected)).toBe(true);
      expect(await verifyFileSha256(tmpFile, '0'.repeat(64))).toBe(false);
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  });

  it('persists dismissed banners by publishRevision in SQLite', () => {
    const db = new MasoomDatabase(':memory:');
    expect(db.getDismissedBanners()).toEqual({});
    db.dismissBanner('bnr-1', 1);
    expect(db.getDismissedBanners()).toEqual({ 'bnr-1': 1 });
    db.dismissBanner('bnr-1', 2);
    expect(db.getDismissedBanners()).toEqual({ 'bnr-1': 2 });
    db.close();
  });
});
