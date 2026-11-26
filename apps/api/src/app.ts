import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { logger } from './utils/logger';
import { pool } from './db';
import { initDb } from './db/init';

import workspacesRoutes from './routes/workspaces';
import apisRoutes from './routes/apis';
import apiKeysRoutes from './routes/api-keys';
import workspaceKeysRoutes from './routes/workspace-keys';
import analyticsRoutes from './routes/analytics';
import auditRoutes from './routes/audit';
import webhooksRoutes from './routes/webhooks';
import logsRoutes from './routes/logs';
import invitationsRoutes from './routes/invitations';
import usersRoutes from './routes/users';

const app = express();

app.set('trust proxy', 1);
app.set('json spaces', 2);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(pinoHttp({ logger }));

let dbInitPromise: Promise<void> | null = null;

/** Initializes database tables once per process, resetting on failure so subsequent calls retry. */
export function ensureDbInitialized(): Promise<void> {
  if (!dbInitPromise) {
    dbInitPromise = initDb().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    await ensureDbInitialized();
    res.json({ status: 'ok' });
  } catch (err) {
    logger.error({ err }, 'Health check database ping failed');
    res.status(500).json({ status: 'error', message: 'Database unreachable' });
  }
});

// Ensure schema is initialized before handling API requests on cold starts
app.use(async (_req, res, next) => {
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    logger.error({ err }, 'Database initialization middleware error');
    res.status(500).json({ error: 'Database initialization failed' });
  }
});

app.use('/workspaces', workspacesRoutes);
app.use('/workspaces', auditRoutes); // Mounts on /workspaces/:id/audit-logs
app.use('/apis', apisRoutes);
app.use('/api-keys', apiKeysRoutes);
app.use('/workspace-keys', workspaceKeysRoutes);
app.use('/analytics', analyticsRoutes);
app.use('/webhooks', webhooksRoutes);
app.use('/logs', logsRoutes);
app.use('/invitations', invitationsRoutes);
app.use('/users', usersRoutes);

export { app };
export default app;
