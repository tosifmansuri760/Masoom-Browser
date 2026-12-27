import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { DEFAULT_REMOTE_CONFIG, ServerDatabase } from '../src/db';

describe('Masoom Server API & Live SSE', () => {
  it('records anonymous pings and reports online/DAU/total stats', async () => {
    const db = new ServerDatabase(':memory:');
    const app = createApp(db, { adminPassword: 'secret', jwtSecret: 'jwt-secret' });

    const pingRes = await request(app).post('/api/analytics/ping').send({
      installId: '11111111-1111-4111-8111-111111111111',
      appVersion: '2.0.0',
      platform: 'win32'
    });
    expect(pingRes.status).toBe(200);

    // Unauthorized stats should fail
    const unauth = await request(app).get('/api/admin/stats');
    expect(unauth.status).toBe(401);

    // Login & fetch stats
    const login = await request(app).post('/api/admin/login').send({ password: 'secret' });
    expect(login.status).toBe(200);
    const token = login.body.token as string;

    const stats = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${token}`);
    expect(stats.status).toBe(200);
    expect(stats.body.onlineUsers).toBe(1);
    expect(stats.body.dailyActiveUsers).toBe(1);
    expect(stats.body.totalInstalls).toBe(1);
    expect(stats.body.osBreakdown).toEqual([{ platform: 'win32', count: 1 }]);
    expect(stats.body.dailyActivity).toHaveLength(7);

    db.close();
  });

  it('validates and updates live remote config via admin endpoint', async () => {
    const db = new ServerDatabase(':memory:');
    const app = createApp(db, { adminPassword: 'secret', jwtSecret: 'jwt-secret' });

    const login = await request(app).post('/api/admin/login').send({ password: 'secret' });
    const token = login.body.token as string;

    const putRes = await request(app)
      .put('/api/admin/config')
      .set('Authorization', `Bearer ${token}`)
      .send({
        themePreset: 'warm-espresso',
        accentColor: '#e5a93c',
        newTabMascotEnabled: false,
        newTabTagline: 'Hello from Admin!',
        newTabBackground: 'default',
        announcement: {
          id: 'v2-launch',
          enabled: true,
          message: 'Masoom v2.0 is live!'
        },
        featuredShortcuts: DEFAULT_REMOTE_CONFIG.featuredShortcuts,
        featureFlags: { splitView: true, vibeMode: false }
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.version).toBe(2);
    expect(putRes.body.themePreset).toBe('warm-espresso');

    const getRes = await request(app).get('/api/config');
    expect(getRes.status).toBe(200);
    expect(getRes.body.newTabTagline).toBe('Hello from Admin!');
    expect(getRes.body.announcement.enabled).toBe(true);

    db.close();
  });
});
