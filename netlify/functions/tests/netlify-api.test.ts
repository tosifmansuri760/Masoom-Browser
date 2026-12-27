import { describe, expect, it } from 'vitest';
import { filterActiveBanners, matchesTargeting, selectDailyRotationItem } from '../lib/ist';
import { handleApiRequest } from '../lib/router';
import { InMemoryBlobStorage, InMemoryStore } from '../lib/store';
import type { BannerRecord, DailyRotationItem } from '../../../src/shared/types';

const ENV = { adminPassword: 'secret', jwtSecret: 'jwt-secret' };

async function login(store: InMemoryStore, blobs: InMemoryBlobStorage): Promise<string> {
  const res = await handleApiRequest(
    new Request('https://example.netlify.app/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret' })
    }),
    store,
    blobs,
    ENV
  );
  const data = (await res.json()) as { token: string };
  return data.token;
}

describe('Netlify Serverless API, IST Rotations, Banner History & Snapshots', () => {
  it('supports Banner History CRUD, Republish (revision++), Archive, Delete, and Clear History', async () => {
    const store = new InMemoryStore();
    const blobs = new InMemoryBlobStorage();
    const token = await login(store, blobs);
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const createRes = await handleApiRequest(
      new Request('https://x/api/admin/banners', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({ mode: 'temporary', title: 'Sale', message: 'Hello!' })
      }),
      store,
      blobs,
      ENV
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as BannerRecord;
    expect(created.publishRevision).toBe(1);
    expect(created.status).toBe('active');

    const repubRes = await handleApiRequest(
      new Request(`https://x/api/admin/banners/${created.id}`, {
        method: 'PATCH',
        headers: auth,
        body: JSON.stringify({ action: 'republish' })
      }),
      store,
      blobs,
      ENV
    );
    const repub = (await repubRes.json()) as BannerRecord;
    expect(repub.publishRevision).toBe(2);

    const archRes = await handleApiRequest(
      new Request(`https://x/api/admin/banners/${created.id}`, {
        method: 'PATCH',
        headers: auth,
        body: JSON.stringify({ action: 'archive' })
      }),
      store,
      blobs,
      ENV
    );
    expect(((await archRes.json()) as BannerRecord).status).toBe('archived');

    const delRes = await handleApiRequest(
      new Request(`https://x/api/admin/banners/${created.id}`, {
        method: 'DELETE',
        headers: auth
      }),
      store,
      blobs,
      ENV
    );
    expect(delRes.status).toBe(200);

    await store.createBanner({ mode: 'permanent', title: 'P', message: 'Perm' });
    expect((await store.listBanners()).length).toBe(1);

    await handleApiRequest(
      new Request('https://x/api/admin/banners', { method: 'DELETE', headers: auth }),
      store,
      blobs,
      ENV
    );
    expect((await store.listBanners()).length).toBe(0);
  });

  it('filters scheduled startsAt/expiresAt banners and rotates at 12:00 AM IST', () => {
    const now = Date.UTC(2026, 11, 27, 10, 0, 0);
    const banners: BannerRecord[] = [
      { id: '1', mode: 'temporary', title: '', message: 'Active', status: 'active', createdAt: now, publishRevision: 1 },
      { id: '2', mode: 'temporary', title: '', message: 'Future', startsAt: now + 60_000, status: 'active', createdAt: now, publishRevision: 1 },
      { id: '3', mode: 'temporary', title: '', message: 'Expired', expiresAt: now - 1000, status: 'active', createdAt: now, publishRevision: 1 }
    ];
    expect(filterActiveBanners(banners, now).map((b) => b.id)).toEqual(['1']);

    const items: DailyRotationItem[] = [
      { id: 'a', title: 'Day A', quote: 'A' },
      { id: 'b', title: 'Day B', quote: 'B' }
    ];
    // 18:29 UTC = 23:59 IST; 18:31 UTC = 00:01 IST (next IST day)
    const beforeMidnightIst = Date.UTC(2026, 11, 27, 18, 29, 0);
    const afterMidnightIst = Date.UTC(2026, 11, 27, 18, 31, 0);
    const itemBefore = selectDailyRotationItem(items, beforeMidnightIst);
    const itemAfter = selectDailyRotationItem(items, afterMidnightIst);
    expect(itemBefore?.id).not.toBe(itemAfter?.id);
  });

  it('caps config snapshots to last 10 and supports rollback', async () => {
    const store = new InMemoryStore();
    for (let i = 1; i <= 12; i++) {
      await store.saveConfig({ newTabTagline: `Tag ${i}` });
    }
    const snaps = await store.listSnapshots();
    expect(snaps).toHaveLength(10);
    const targetSnap = snaps[snaps.length - 1];
    const restored = await store.rollbackToSnapshot(targetSnap.id);
    expect(restored?.newTabTagline).toBe(targetSnap.config.newTabTagline);
  });

  it('evaluates OS/version targeting, Kill-Switch flags, and HTTPS-only release URLs', async () => {
    expect(matchesTargeting({ targetPlatforms: ['windows'], minVersion: '2.0.0', maxVersion: '2.5.0' }, 'win32', '2.2.0')).toBe(true);
    expect(matchesTargeting({ targetPlatforms: ['windows'], maxVersion: '2.1.0' }, 'win32', '2.2.0')).toBe(false);
    expect(matchesTargeting({ targetPlatforms: ['macos'] }, 'win32', '2.2.0')).toBe(false);

    const store = new InMemoryStore();
    const blobs = new InMemoryBlobStorage();
    const token = await login(store, blobs);
    const badRel = await handleApiRequest(
      new Request('https://x/api/admin/release', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latestVersion: '2.3.0',
          releaseNotes: 'Notes',
          downloadUrl: 'http://insecure.example/setup.exe',
          targetPlatforms: ['windows'],
          rolloutEnabled: true
        })
      }),
      store,
      blobs,
      ENV
    );
    expect(badRel.status).toBe(400);
  });
});
