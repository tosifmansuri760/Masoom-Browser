import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'masoom-admin-change-me';

interface BannerItem {
  id: string;
  mode: 'temporary' | 'permanent';
  title: string;
  message: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  bgColor?: string;
  startsAt?: number | null;
  expiresAt?: number | null;
  status: 'active' | 'archived' | 'expired';
  createdAt: number;
  publishRevision: number;
  targeting?: { targetPlatforms: string[]; minVersion?: string; maxVersion?: string };
}

interface SnapshotItem {
  id: string;
  version: number;
  createdAt: number;
  label: string;
  config: Record<string, unknown>;
}

const DEFAULT_CONFIG: Record<string, unknown> = {
  version: 1,
  updatedAt: Date.now(),
  themePreset: 'matte-graphite',
  accentColor: '#9ca3af',
  festivalPreset: 'default',
  greetingText: '',
  newTabMascotEnabled: true,
  newTabTagline: 'Your friendly private browser',
  newTabBackground: 'default',
  newTabOverlayOpacity: 0.35,
  newTabOverlayBlur: 0,
  announcement: { id: '', enabled: false, message: '' },
  banners: [] as BannerItem[],
  dailyRotation: [] as { id: string; title: string; quote: string; bgColor?: string }[],
  activeDailyRotation: null,
  appRelease: null as Record<string, unknown> | null,
  targeting: { targetPlatforms: ['windows', 'macos', 'linux'] },
  killSwitch: {
    disableRemoteThemes: false,
    pauseTelemetry: false,
    maintenanceMode: false,
    maintenanceMessage: 'Masoom services are undergoing brief maintenance. Local browsing remains available.'
  },
  featuredShortcuts: [
    { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'GitHub', url: 'https://github.com' },
    { title: 'Discord', url: 'https://discord.com' },
    { title: 'ChatGPT', url: 'https://chatgpt.com' }
  ],
  featureFlags: { splitView: true, vibeMode: true }
};

export function startSilentLocalFallbackServer(port = 4782, userDataDir?: string): http.Server | null {
  const stateFile = userDataDir ? path.join(userDataDir, 'local-admin-state.json') : null;
  let config = structuredClone(DEFAULT_CONFIG);
  let banners: BannerItem[] = [];
  let snapshots: SnapshotItem[] = [];
  let release: Record<string, unknown> | null = null;
  const blobs = new Map<string, { data: Buffer; contentType: string }>();
  const installs = new Map<string, { appVersion: string; platform: string; lastSeenAt: number }>();
  const daily = new Map<string, Set<string>>();
  const tokens = new Set<string>();

  if (stateFile && fs.existsSync(stateFile)) {
    try {
      const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as {
        config?: Record<string, unknown>;
        banners?: BannerItem[];
        snapshots?: SnapshotItem[];
        release?: Record<string, unknown> | null;
      };
      if (saved.config) config = { ...DEFAULT_CONFIG, ...saved.config };
      if (Array.isArray(saved.banners)) banners = saved.banners;
      if (Array.isArray(saved.snapshots)) snapshots = saved.snapshots;
      if (saved.release !== undefined) release = saved.release;
    } catch {
      // ignore corrupted state file
    }
  }

  const persistState = () => {
    if (!stateFile) return;
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(
        stateFile,
        JSON.stringify({ config, banners, snapshots, release }, null, 2),
        'utf8'
      );
    } catch {
      // ignore disk write errors
    }
  };

  const readJson = (req: http.IncomingMessage): Promise<Record<string, unknown>> =>
    new Promise((resolve) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try {
          resolve(JSON.parse(raw || '{}') as Record<string, unknown>);
        } catch {
          resolve({});
        }
      });
    });

  const sendJson = (res: http.ServerResponse, status: number, data: unknown) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization'
    });
    res.end(JSON.stringify(data));
  };

  const isAuth = (req: http.IncomingMessage) => {
    const h = req.headers.authorization || '';
    const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
    return Boolean(tok && tokens.has(tok));
  };

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,Authorization'
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const p = url.pathname;

    if (req.method === 'GET' && p === '/api/health') {
      sendJson(res, 200, { ok: true, mode: 'local-fallback' });
      return;
    }

    if (req.method === 'POST' && p === '/api/analytics/ping') {
      const b = await readJson(req);
      const id = String(b.installId || '');
      if (id) {
        installs.set(id, {
          appVersion: String(b.appVersion || '2.0.0'),
          platform: String(b.platform || 'win32'),
          lastSeenAt: Date.now()
        });
        const day = new Date().toISOString().slice(0, 10);
        const s = daily.get(day) ?? new Set<string>();
        s.add(id);
        daily.set(day, s);
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && p === '/api/config') {
      const now = Date.now();
      const activeBanners = banners.filter(
        (b) => b.status === 'active' && (!b.startsAt || now >= b.startsAt) && (!b.expiresAt || now < b.expiresAt)
      );
      const rotList = (config.dailyRotation as { id: string; title: string; quote: string; bgColor?: string }[]) || [];
      const istDay = Math.floor((now + 5.5 * 3600_000) / 86_400_000);
      const activeDailyRotation = rotList.length > 0 ? rotList[istDay % rotList.length] : null;
      sendJson(res, 200, {
        ...config,
        banners: activeBanners,
        activeDailyRotation,
        appRelease: release && release.rolloutEnabled ? release : null
      });
      return;
    }

    if (req.method === 'GET' && p.startsWith('/api/assets/')) {
      const key = decodeURIComponent(p.slice('/api/assets/'.length));
      const item = blobs.get(key);
      if (!item) {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      res.writeHead(200, { 'Content-Type': item.contentType, 'Access-Control-Allow-Origin': '*' });
      res.end(item.data);
      return;
    }

    if (req.method === 'POST' && p === '/api/admin/login') {
      const b = await readJson(req);
      if (b.password !== ADMIN_PASSWORD) {
        sendJson(res, 401, { error: 'Invalid admin password' });
        return;
      }
      const tok = crypto.randomBytes(24).toString('hex');
      tokens.add(tok);
      sendJson(res, 200, { token: tok });
      return;
    }

    if (p.startsWith('/api/admin/')) {
      if (!isAuth(req)) {
        sendJson(res, 401, { error: 'Unauthorized' });
        return;
      }
      if (req.method === 'GET' && p === '/api/admin/stats') {
        const now = Date.now();
        const fiveMinAgo = now - 5 * 60_000;
        let onlineUsers = 0;
        const osMap = new Map<string, number>();
        const verMap = new Map<string, number>();
        for (const v of installs.values()) {
          if (v.lastSeenAt >= fiveMinAgo) onlineUsers++;
          osMap.set(v.platform, (osMap.get(v.platform) || 0) + 1);
          verMap.set(v.appVersion, (verMap.get(v.appVersion) || 0) + 1);
        }
        const today = new Date(now).toISOString().slice(0, 10);
        const dailyActivity: { date: string; activeUsers: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const date = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
          dailyActivity.push({ date, activeUsers: daily.get(date)?.size ?? 0 });
        }
        sendJson(res, 200, {
          onlineUsers,
          dailyActiveUsers: daily.get(today)?.size ?? 0,
          totalInstalls: installs.size,
          osBreakdown: Array.from(osMap.entries()).map(([platform, count]) => ({ platform, count })),
          versionBreakdown: Array.from(verMap.entries()).map(([version, count]) => ({ version, count })),
          dailyActivity
        });
        return;
      }
      if (req.method === 'GET' && p === '/api/admin/config') {
        sendJson(res, 200, { ...config, banners, appRelease: release });
        return;
      }
      if (req.method === 'PUT' && p === '/api/admin/config') {
        const b = await readJson(req);
        config = { ...config, ...b, version: Number(config.version || 0) + 1, updatedAt: Date.now() };
        snapshots.unshift({
          id: `snap-${Date.now()}`,
          version: Number(config.version),
          createdAt: Date.now(),
          label: 'Published Update',
          config: structuredClone(config)
        });
        snapshots = snapshots.slice(0, 10);
        persistState();
        sendJson(res, 200, { ...config, banners, appRelease: release });
        return;
      }
      if (req.method === 'PUT' && p === '/api/admin/release') {
        const b = await readJson(req);
        release = b.clear ? null : { ...b, publishedAt: Date.now() };
        persistState();
        sendJson(res, 200, release || { ok: true, appRelease: null });
        return;
      }
      if (req.method === 'GET' && p === '/api/admin/banners') {
        sendJson(res, 200, banners);
        return;
      }
      if (req.method === 'POST' && p === '/api/admin/banners') {
        const b = await readJson(req);
        const item: BannerItem = {
          id: `bnr-${Date.now()}`,
          mode: (b.mode as 'temporary' | 'permanent') || 'temporary',
          title: String(b.title || ''),
          message: String(b.message || ''),
          imageUrl: b.imageUrl ? String(b.imageUrl) : undefined,
          ctaLabel: b.ctaLabel ? String(b.ctaLabel) : undefined,
          ctaUrl: b.ctaUrl ? String(b.ctaUrl) : undefined,
          bgColor: b.bgColor ? String(b.bgColor) : undefined,
          startsAt: typeof b.startsAt === 'number' ? b.startsAt : null,
          expiresAt: typeof b.expiresAt === 'number' ? b.expiresAt : null,
          targeting: b.targeting as BannerItem['targeting'],
          status: 'active',
          createdAt: Date.now(),
          publishRevision: 1
        };
        banners.unshift(item);
        persistState();
        sendJson(res, 201, item);
        return;
      }
      if (req.method === 'DELETE' && p === '/api/admin/banners') {
        banners = [];
        persistState();
        sendJson(res, 200, { ok: true });
        return;
      }
      if (p.startsWith('/api/admin/banners/')) {
        const id = decodeURIComponent(p.slice('/api/admin/banners/'.length));
        const idx = banners.findIndex((x) => x.id === id);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Not found' });
          return;
        }
        if (req.method === 'DELETE') {
          banners.splice(idx, 1);
          persistState();
          sendJson(res, 200, { ok: true });
          return;
        }
        if (req.method === 'PATCH') {
          const b = await readJson(req);
          const cur = banners[idx];
          if (b.action === 'archive') {
            banners[idx] = { ...cur, status: 'archived' };
          } else {
            const patch = (b.patch as Partial<BannerItem>) || {};
            banners[idx] = { ...cur, ...patch, status: 'active', publishRevision: cur.publishRevision + 1 };
          }
          persistState();
          sendJson(res, 200, banners[idx]);
          return;
        }
      }
      if (req.method === 'GET' && p === '/api/admin/snapshots') {
        sendJson(res, 200, snapshots);
        return;
      }
      if (req.method === 'POST' && p.startsWith('/api/admin/rollback/')) {
        const id = decodeURIComponent(p.slice('/api/admin/rollback/'.length));
        const snap = snapshots.find((s) => s.id === id);
        if (!snap) {
          sendJson(res, 404, { error: 'Not found' });
          return;
        }
        config = { ...snap.config, version: Number(config.version || 0) + 1, updatedAt: Date.now() };
        persistState();
        sendJson(res, 200, { ...config, banners, appRelease: release });
        return;
      }
      if (req.method === 'POST' && p === '/api/admin/upload') {
        const b = await readJson(req);
        const key = `img-${Date.now()}.png`;
        blobs.set(key, {
          data: Buffer.from(String(b.base64 || ''), 'base64'),
          contentType: String(b.contentType || 'image/png')
        });
        sendJson(res, 201, { key, url: `/api/assets/${key}` });
        return;
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  });

  server.on('error', () => {
    // Port already in use — silently skip local fallback
  });
  server.listen(port, '127.0.0.1');
  return server;
}
