import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cors from 'cors';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { AppConfig, createConfig } from './config';
import { createStorageAdapter, StorageAdapter } from './storage/storage';
import { createAuthRouter } from './routes/auth';
import { createDocumentsRouter } from './routes/documents';
import { createAuditRouter } from './routes/audit';
import { createCsrfOriginGuard } from './middleware/csrf';

export interface AppBundle {
  app: express.Express;
  config: AppConfig;
  storage: StorageAdapter;
}

export async function createApp(overrides: Partial<AppConfig> = {}): Promise<AppBundle> {
  const config = createConfig(overrides);

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(config.mongoUri);
  }

  const storage = createStorageAdapter(config);
  const app = express();

  app.disable('x-powered-by');
  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(
    cors({
      origin: config.frontendOrigin,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(createCsrfOriginGuard(config.frontendOrigin));

  app.use(
    session({
      name: config.sessionCookieName,
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        client: mongoose.connection.getClient() as unknown as Parameters<typeof MongoStore.create>[0]['client'],
        collectionName: 'sessions',
        ttl: Math.floor(config.sessionTtlMs / 1000),
      }),
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isProduction,
        maxAge: config.sessionTtlMs,
      },
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' blob:; object-src 'self' blob:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
    );
    if (config.isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
      status: dbConnected ? 'ok' : 'degraded',
      database: dbConnected ? 'connected' : 'disconnected',
      storage: config.s3?.bucket ? 's3' : 'local',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.use('/api/auth', createAuthRouter(config));
  app.use('/api/documents', createDocumentsRouter(config, storage));
  app.use('/api/audit', createAuditRouter(config));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Serve built React frontend if present (never serves private storage)
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const maybeMulter = err as { code?: string };
    if (maybeMulter?.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'File exceeds maximum allowed size (25 MB)' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, config, storage };
}
