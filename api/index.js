// Vercel entry point. Vercel serves the built UI (frontend/dist) from its CDN and sends
// /api, /uploads and /healthz here, to the same Express app that `npm start` runs.
import { assertConfig } from '../backend/src/config.js';
import { migrate } from '../backend/src/db/index.js';
import { seed } from '../backend/src/db/seed.js';
import { createApp } from '../backend/src/app.js';

assertConfig();
// Serverless functions have no lasting disk, so a SQLite file would be lost. Use PostgreSQL.
if (!process.env.DATABASE_URL) {
  throw new Error('Set DATABASE_URL to a PostgreSQL database in the Vercel project settings.');
}

// Runs once per cold start; later requests reuse it.
const ready = migrate().then(seed);
const app = createApp();

export default async function handler(req, res) {
  await ready;
  return app(req, res);
}
