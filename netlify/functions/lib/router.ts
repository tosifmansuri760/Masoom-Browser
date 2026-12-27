import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { BackendStore, BlobStorage } from './store';

const PingSchema = z.object({
  installId: z.string().uuid(),
  appVersion: z.string().min(1).max(32),
  platform: z.string().min(1).max(32),
  timestamp: z.number().optional()
});

const LoginSchema = z.object({
  password: z.string().min(1).max(200)
});

const TargetingSchema = z.object({
  targetPlatforms: z.array(z.enum(['windows', 'macos', 'linux'])).min(1),
  minVersion: z.string().max(32).optional(),
  maxVersion: z.string().max(32).optional()
});

const ReleaseSchema = z.object({
  latestVersion: z.string().min(1).max(32),
  minRequiredVersion: z.string().max(32).optional(),
  releaseNotes: z.string().max(4000),
  downloadUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://'), 'Download URL must use HTTPS'),
  sha256: z
    .string()
    .regex(/^[a-fA-F0-9]{64}$/)
    .optional()
    .or(z.literal('')),
  targetPlatforms: z.array(z.enum(['windows', 'macos', 'linux'])).min(1),
  rolloutEnabled: z.boolean()
});

const BannerCreateSchema = z.object({
  mode: z.enum(['temporary', 'permanent']),
  title: z.string().max(120).default(''),
  message: z.string().min(1).max(1000),
  imageUrl: z.string().max(1000).optional(),
  imageKey: z.string().max(200).optional(),
  ctaLabel: z.string().max(60).optional(),
  ctaUrl: z.string().max(1000).optional(),
  bgColor: z.string().max(32).optional(),
  startsAt: z.number().nullable().optional(),
  expiresAt: z.number().nullable().optional(),
  targeting: TargetingSchema.optional()
});

const BannerPatchSchema = z.object({
  action: z.enum(['archive', 'republish', 'edit']),
  patch: BannerCreateSchema.partial().optional()
});

const ConfigUpdateSchema = z
  .object({
    themePreset: z.enum(['matte-graphite', 'crisp-light', 'warm-espresso', 'nordic-slate']).optional(),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    festivalPreset: z.enum(['default', 'diwali', 'eid', 'christmas']).optional(),
    greetingText: z.string().max(200).optional(),
    newTabMascotEnabled: z.boolean().optional(),
    newTabTagline: z.string().min(1).max(120).optional(),
    newTabBackground: z.string().max(1000).optional(),
    newTabOverlayOpacity: z.number().min(0).max(1).optional(),
    newTabOverlayBlur: z.number().min(0).max(40).optional(),
    announcement: z
      .object({
        id: z.string().max(80),
        enabled: z.boolean(),
        message: z.string().max(300),
        linkUrl: z.string().max(500).optional(),
        linkText: z.string().max(60).optional()
      })
      .optional(),
    dailyRotation: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          title: z.string().min(1).max(120),
          quote: z.string().min(1).max(500),
          imageUrl: z.string().max(1000).optional(),
          bgColor: z.string().max(32).optional()
        })
      )
      .max(60)
      .optional(),
    targeting: TargetingSchema.optional(),
    killSwitch: z
      .object({
        disableRemoteThemes: z.boolean(),
        pauseTelemetry: z.boolean(),
        maintenanceMode: z.boolean(),
        maintenanceMessage: z.string().max(500)
      })
      .optional(),
    featuredShortcuts: z
      .array(
        z.object({
          title: z.string().min(1).max(40),
          url: z.string().url()
        })
      )
      .max(12)
      .optional(),
    featureFlags: z
      .object({
        splitView: z.boolean(),
        vibeMode: z.boolean()
      })
      .optional()
  })
  .strict();

const UploadSchema = z.object({
  filename: z.string().min(1).max(120),
  contentType: z.string().regex(/^image\/(png|jpeg|jpg|webp|gif|svg\+xml)$/i),
  base64: z.string().min(1).max(8_000_000)
});

export interface ApiEnv {
  adminPassword: string;
  jwtSecret: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
  });
}

function verifyAdmin(req: Request, jwtSecret: string): boolean {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  try {
    jwt.verify(token, jwtSecret);
    return true;
  } catch {
    return false;
  }
}

export async function handleApiRequest(
  req: Request,
  store: BackendStore,
  blobs: BlobStorage,
  env: ApiEnv
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/\.netlify\/functions\/api/, '/api').replace(/\/+$/, '') || '/';

  if (req.method === 'GET' && path === '/api/health') {
    return json({ ok: true, service: 'masoom-netlify-api' });
  }

  if (req.method === 'POST' && path === '/api/analytics/ping') {
    const body = await req.json().catch(() => null);
    const parsed = PingSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'Invalid ping payload' }, 400);
    await store.recordPing(parsed.data.installId, parsed.data.appVersion, parsed.data.platform);
    return json({ ok: true });
  }

  if (req.method === 'GET' && path === '/api/config') {
    const cfg = await store.getPublicConfig();
    return json(cfg);
  }

  if (req.method === 'GET' && path.startsWith('/api/assets/')) {
    const key = decodeURIComponent(path.slice('/api/assets/'.length));
    if (!key || key.includes('..') || key.includes('/')) {
      return json({ error: 'Invalid asset key' }, 400);
    }
    const blob = await blobs.get(key);
    if (!blob) return json({ error: 'Not found' }, 404);
    return new Response(new Uint8Array(blob.data), {
      status: 200,
      headers: {
        'Content-Type': blob.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...CORS_HEADERS
      }
    });
  }

  if (req.method === 'POST' && path === '/api/admin/login') {
    const body = await req.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success || parsed.data.password !== env.adminPassword) {
      return json({ error: 'Invalid admin password' }, 401);
    }
    const token = jwt.sign({ role: 'admin' }, env.jwtSecret, { expiresIn: '24h' });
    return json({ token });
  }

  // Admin protected routes
  if (path.startsWith('/api/admin/')) {
    if (!verifyAdmin(req, env.jwtSecret)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    if (req.method === 'GET' && path === '/api/admin/stats') {
      return json(await store.getStats());
    }

    if (req.method === 'GET' && path === '/api/admin/config') {
      return json(await store.getRawConfig());
    }

    if (req.method === 'PUT' && path === '/api/admin/config') {
      const body = await req.json().catch(() => null);
      const parsed = ConfigUpdateSchema.safeParse(body);
      if (!parsed.success) return json({ error: 'Invalid config payload', details: parsed.error.flatten() }, 400);
      return json(await store.saveConfig(parsed.data));
    }

    if (req.method === 'PUT' && path === '/api/admin/release') {
      const body = await req.json().catch(() => null);
      if (body === null || (typeof body === 'object' && 'clear' in body && body.clear === true)) {
        await store.saveRelease(null);
        return json({ ok: true, appRelease: null });
      }
      const parsed = ReleaseSchema.safeParse(body);
      if (!parsed.success) return json({ error: 'Invalid release payload', details: parsed.error.flatten() }, 400);
      const saved = await store.saveRelease({
        ...parsed.data,
        sha256: parsed.data.sha256 || undefined,
        publishedAt: Date.now()
      });
      return json(saved);
    }

    if (req.method === 'GET' && path === '/api/admin/banners') {
      return json(await store.listBanners());
    }

    if (req.method === 'POST' && path === '/api/admin/banners') {
      const body = await req.json().catch(() => null);
      const parsed = BannerCreateSchema.safeParse(body);
      if (!parsed.success) return json({ error: 'Invalid banner payload', details: parsed.error.flatten() }, 400);
      return json(await store.createBanner(parsed.data), 201);
    }

    if (req.method === 'DELETE' && path === '/api/admin/banners') {
      await store.clearBannerHistory();
      return json({ ok: true });
    }

    if (path.startsWith('/api/admin/banners/')) {
      const id = decodeURIComponent(path.slice('/api/admin/banners/'.length));
      if (req.method === 'PATCH') {
        const body = await req.json().catch(() => null);
        const parsed = BannerPatchSchema.safeParse(body);
        if (!parsed.success) return json({ error: 'Invalid banner patch' }, 400);
        const updated = await store.updateBanner(id, parsed.data.action, parsed.data.patch);
        if (!updated) return json({ error: 'Banner not found' }, 404);
        return json(updated);
      }
      if (req.method === 'DELETE') {
        const ok = await store.deleteBanner(id);
        if (!ok) return json({ error: 'Banner not found' }, 404);
        return json({ ok: true });
      }
    }

    if (req.method === 'GET' && path === '/api/admin/snapshots') {
      return json(await store.listSnapshots());
    }

    if (req.method === 'POST' && path.startsWith('/api/admin/rollback/')) {
      const snapId = decodeURIComponent(path.slice('/api/admin/rollback/'.length));
      const restored = await store.rollbackToSnapshot(snapId);
      if (!restored) return json({ error: 'Snapshot not found' }, 404);
      return json(restored);
    }

    if (req.method === 'POST' && path === '/api/admin/upload') {
      const body = await req.json().catch(() => null);
      const parsed = UploadSchema.safeParse(body);
      if (!parsed.success) return json({ error: 'Invalid image upload' }, 400);
      const safeExt = parsed.data.filename.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'png';
      const key = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
      const buf = Buffer.from(parsed.data.base64, 'base64');
      await blobs.put(key, buf, parsed.data.contentType);
      return json({ key, url: `/api/assets/${key}` }, 201);
    }
  }

  return json({ error: 'Not found' }, 404);
}
