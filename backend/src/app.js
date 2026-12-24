import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { config } from './config.js';
import { db } from './db/index.js';
import { csrfGuard, generalLimiter, headers } from './middleware/security.js';
import { errorHandler, HttpError } from './middleware/errors.js';
import { publicRoutes } from './routes/public.js';
import { customerRoutes } from './routes/customer.js';
import { sellerRoutes } from './routes/seller.js';
import { adminRoutes } from './routes/admin.js';
import { staffRoutes } from './routes/staff.js';

const dist = config.frontendDist;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(headers, compression());

  app.get('/healthz', async (req, res) => {
    await db.raw('select 1');
    res.json({ ok: true });
  });

  app.use('/uploads', express.static(config.uploadDir, { index: false, dotfiles: 'deny', maxAge: '7d' }));

  const api = express.Router();
  const small = express.json({ limit: '50kb' });
  api.use(generalLimiter, cookieParser(), csrfGuard);
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Photo uploads have their own, larger body limit on the route (after authentication).
    if (req.path === '/seller/photo' || req.path === '/seller/custom-products') return next();
    small(req, res, next);
  });
  api.use('/customer', customerRoutes);
  api.use('/seller', sellerRoutes);
  api.use('/admin', adminRoutes);
  api.use('/staff', staffRoutes);
  api.use(publicRoutes);
  api.use(() => { throw new HttpError(404, 'Not found'); });
  app.use('/api', api);

  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false }));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
