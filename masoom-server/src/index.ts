import 'dotenv/config';
import path from 'node:path';
import { createApp } from './app';
import { ServerDatabase } from './db';

const port = Number(process.env.PORT) || 4782;
const dbPath = path.resolve(process.env.DB_PATH || './masoom-server.db');
const adminPassword = process.env.ADMIN_PASSWORD || 'masoom-admin-change-me';
const jwtSecret = process.env.JWT_SECRET || 'masoom-dev-jwt-secret-change-in-prod';
const corsOrigin = process.env.CORS_ORIGIN || '*';

const db = new ServerDatabase(dbPath);
const app = createApp(db, { adminPassword, jwtSecret, corsOrigin });

const server = app.listen(port, () => {
  console.log(`Masoom Server listening on http://127.0.0.1:${port}`);
});

process.on('SIGINT', () => {
  server.close();
  db.close();
  process.exit(0);
});
