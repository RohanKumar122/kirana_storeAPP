import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Project root (two levels up from backend/src). .env, data/ and frontend/dist live there,
// so commands work the same whether they run from the root or from backend/.
export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const fromRoot = (p) => path.resolve(rootDir, p);

dotenv.config({ path: fromRoot('.env'), quiet: true });

const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== undefined ? Number(v) : d);
const publicUrl = (process.env.PUBLIC_URL || 'http://localhost:4000').replace(/\/+$/, '');

export const config = {
  port: num(process.env.PORT, 4000),
  publicUrl,
  https: publicUrl.startsWith('https://'),
  superadmin: {
    email: (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase(),
    name: process.env.SUPERADMIN_NAME || 'Superadmin',
    passwordHash: process.env.SUPERADMIN_PASSWORD_HASH || '',
  },
  databaseUrl: process.env.DATABASE_URL || '',
  sqliteFile: fromRoot(process.env.SQLITE_FILE || './data/kirana.db'),
  uploadDir: fromRoot(process.env.UPLOAD_DIR || './data/uploads'),
  seedDemo: process.env.SEED_DEMO === 'true',
  demoPassword: process.env.DEMO_PASSWORD || '',
  trustProxy: num(process.env.TRUST_PROXY, 0),
  barcodeLookup: process.env.BARCODE_LOOKUP !== 'false',
  rateGeneral: num(process.env.RATE_LIMIT_GENERAL, 1500),
  rateAuth: num(process.env.RATE_LIMIT_AUTH, 30),
  frontendDist: fromRoot('frontend/dist'),
};

export function assertConfig() {
  const { email, passwordHash } = config.superadmin;
  if (!email || !/^\$2[aby]\$\d\d\$.{53}$/.test(passwordHash)) {
    throw new Error('SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD_HASH missing or invalid in .env (run: npm run setup)');
  }
}
