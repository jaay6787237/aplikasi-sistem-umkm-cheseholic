/**
 * Cheeseholic Fullstack Node.js + Express + Vite Server
 * Provides REST Database APIs and mounts Vite middlewares in dev mode.
 */

import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { apiRouter } from './src/server/api.ts';
import { closePool } from './src/db/index.ts';

dotenv.config({ path: '.env.local', override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  // Parse JSON and form payloads
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // Mount API Router first so /api/auth/login and /api/health respond immediately on boot
  app.use('/api', apiRouter);

  if (!isProd) {
    // Initialize Vite dev middleware without blocking port binding for /api/*
    const viteMiddlewarePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
          watch: process.env.DISABLE_HMR === 'true' ? null : {},
        },
        appType: 'spa',
      }).then((vite) => vite.middlewares)
    );

    viteMiddlewarePromise.catch((err) => {
      console.error('[Cheeseholic Server] Vite middleware init error:', err);
    });

    app.use(async (req, res, next) => {
      try {
        const viteMiddlewares = await viteMiddlewarePromise;
        viteMiddlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    // In prod: serve compiled client assets from dist
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));

    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Cheeseholic Server] Running on http://localhost:${PORT} (${isProd ? 'production' : 'development'})`);
    console.log(`[Cheeseholic Database] API Endpoints ready at /api/* with x-api-key security.`);
  });

  const shutdown = async () => {
    server.close();
    await closePool();
    process.exit(0);
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('[Cheeseholic Server] Startup error:', err);
  process.exit(1);
});
