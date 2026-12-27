import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { RemoteConfig, ServerDatabase } from './db';

const PingSchema = z.object({
  installId: z.string().uuid(),
  appVersion: z.string().min(1).max(32),
  platform: z.string().min(1).max(32),
  timestamp: z.number().optional()
});

const LoginSchema = z.object({
  password: z.string().min(1).max(200)
});

const RemoteConfigUpdateSchema = z.object({
  themePreset: z.enum(['matte-graphite', 'crisp-light', 'warm-espresso', 'nordic-slate']),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  newTabMascotEnabled: z.boolean(),
  newTabTagline: z.string().min(1).max(120),
  newTabBackground: z.string().max(500),
  announcement: z.object({
    id: z.string().max(80),
    enabled: z.boolean(),
    message: z.string().max(300),
    linkUrl: z.string().max(500).optional(),
    linkText: z.string().max(60).optional()
  }),
  featuredShortcuts: z
    .array(
      z.object({
        title: z.string().min(1).max(40),
        url: z.string().url()
      })
    )
    .max(12),
  featureFlags: z.object({
    splitView: z.boolean(),
    vibeMode: z.boolean()
  })
});

export interface ServerOptions {
  adminPassword: string;
  jwtSecret: string;
  corsOrigin?: string;
}

export function createApp(database: ServerDatabase, opts: ServerOptions) {
  const app = express();
  const sseClients = new Set<Response>();

  app.use(cors({ origin: opts.corsOrigin || '*' }));
  app.use(express.json({ limit: '64kb' }));

  const broadcastConfig = (cfg: RemoteConfig) => {
    const payload = `data: ${JSON.stringify(cfg)}\n\n`;
    for (const res of sseClients) {
      res.write(payload);
    }
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      jwt.verify(token, opts.jwtSecret);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'masoom-server', clients: sseClients.size });
  });

  // Anonymous browser telemetry ping
  app.post('/api/analytics/ping', (req, res) => {
    const parsed = PingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ping payload' });
      return;
    }
    database.recordPing(parsed.data.installId, parsed.data.appVersion, parsed.data.platform);
    res.json({ ok: true });
  });

  // Public remote config fetch
  app.get('/api/config', (_req, res) => {
    res.json(database.getConfig());
  });

  // Live SSE stream for connected Masoom browsers
  app.get('/api/config/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write(`data: ${JSON.stringify(database.getConfig())}\n\n`);
    sseClients.add(res);

    const keepalive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success || parsed.data.password !== opts.adminPassword) {
      res.status(401).json({ error: 'Invalid admin password' });
      return;
    }
    const token = jwt.sign({ role: 'admin' }, opts.jwtSecret, { expiresIn: '24h' });
    res.json({ token });
  });

  // Admin analytics stats
  app.get('/api/admin/stats', requireAdmin, (_req, res) => {
    res.json({
      ...database.getStats(),
      connectedStreams: sseClients.size
    });
  });

  // Admin live config update (saves to SQLite + pushes SSE to all browsers)
  app.put('/api/admin/config', requireAdmin, (req, res) => {
    const parsed = RemoteConfigUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid config payload', details: parsed.error.flatten() });
      return;
    }
    const updated = database.saveConfig(parsed.data);
    broadcastConfig(updated);
    res.json(updated);
  });

  return app;
}
