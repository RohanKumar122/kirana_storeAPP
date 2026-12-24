// Sets a new superadmin password: npm run set-password
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import bcrypt from 'bcryptjs';

// .env lives in the project root, two levels up from backend/scripts.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const envFile = path.join(root, '.env');

let muted = false;
const output = new Writable({
  write(chunk, _enc, cb) {
    if (!muted) process.stdout.write(chunk);
    cb();
  },
});
const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
process.stdout.write('New superadmin password (min 10 characters, hidden): ');
muted = true;
rl.question('', (password) => {
  rl.close();
  process.stdout.write('\n');
  if (password.length < 10 || Buffer.byteLength(password) > 72) {
    console.error('Password must be 10 to 72 characters.');
    process.exit(1);
  }
  const line = `SUPERADMIN_PASSWORD_HASH='${bcrypt.hashSync(password, 12)}'`;
  const env = fs.readFileSync(envFile, 'utf8');
  fs.writeFileSync(envFile, env.replace(/^SUPERADMIN_PASSWORD_HASH=.*$/m, () => line));
  console.log('Updated .env. Restart the app to apply. Existing superadmin sessions are ended on restart.');
});
