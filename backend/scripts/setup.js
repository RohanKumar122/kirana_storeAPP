// Creates .env on first run with random credentials. Safe to run repeatedly.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

// .env lives in the project root, two levels up from backend/scripts.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const envFile = path.join(root, '.env');

if (fs.existsSync(envFile) || process.env.SKIP_SETUP) process.exit(0);

const secret = () => crypto.randomBytes(12).toString('base64url');
const adminPassword = secret();
const demoPassword = secret();
const dbPassword = secret();

let env = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
const set = (key, value) => {
  env = env.replace(new RegExp(`^${key}=.*$`, 'm'), () => `${key}=${value}`);
};
// Single quotes stop dotenv and docker compose from expanding the "$" in bcrypt hashes.
set('SUPERADMIN_PASSWORD_HASH', `'${bcrypt.hashSync(adminPassword, 12)}'`);
set('DEMO_PASSWORD', demoPassword);
set('POSTGRES_PASSWORD', dbPassword);
set('SEED_DEMO', 'true');
const superEmail = env.match(/^SUPERADMIN_EMAIL=(.*)$/m)[1];
fs.writeFileSync(envFile, env, { mode: 0o600 });

console.log(`
  .env created. SAVE THESE NOW (the superadmin password is stored only as a hash):

    Superadmin  ${superEmail}   ${adminPassword}
    Demo seller ramesh@demo.local    ${demoPassword}
    Demo buyer  9000000001           ${demoPassword}

  Change the superadmin password any time with: npm run set-password
`);
