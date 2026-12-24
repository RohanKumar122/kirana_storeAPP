import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { HttpError } from '../middleware/errors.js';

const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const COOKIE = { superadmin: 'sid_super', seller: 'sid_seller', customer: 'sid_buyer', staff: 'sid_staff' };
const TTL_HOURS = { superadmin: 8, seller: 24 * 14, customer: 24 * 30, staff: 24 * 7 };
const TABLE = { seller: 'sellers', customer: 'customers', staff: 'staff' };
// Compared against when the account does not exist, so response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);

export const hashPassword = (p) => bcrypt.hash(p, 12);

const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: config.https, path: '/api' });

export async function startSession(res, role, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const maxAge = TTL_HOURS[role] * 3600_000;
  await db('sessions').insert({ token_hash: sha(token), role, user_id: userId, expires_at: Date.now() + maxAge });
  res.cookie(COOKIE[role], token, { ...cookieOptions(), maxAge });
}

export async function endSession(req, res, role) {
  const token = req.cookies[COOKIE[role]];
  if (token) await db('sessions').where({ token_hash: sha(token) }).del();
  res.clearCookie(COOKIE[role], cookieOptions());
}

export const endAllSessions = (role, userId, trx = db) => trx('sessions').where({ role, user_id: userId }).del();

export function requireRole(role) {
  return async (req, res, next) => {
    const token = req.cookies[COOKIE[role]];
    const session = token && (await db('sessions').where({ token_hash: sha(token), role }).first());
    if (!session || session.expires_at < Date.now()) throw new HttpError(401, 'Please sign in');
    if (role === 'superadmin') {
      req.user = { id: 0, name: config.superadmin.name, email: config.superadmin.email };
    } else {
      const user = await db(TABLE[role]).where({ id: session.user_id }).first();
      // Customers have no status column; sellers use active/suspended, staff active/disabled.
      if (!user || (user.status && user.status !== 'active')) throw new HttpError(401, 'Account is not active');
      delete user.password_hash;
      req.user = user;
    }
    next();
  };
}

// Password check with lockout: 5 wrong tries lock that account+IP for 15 minutes.
export async function verifyLogin(req, identity, password, hash) {
  const key = sha(`${identity}|${req.ip}`);
  const now = Date.now();
  const row = await db('login_attempts').where({ key }).first();
  if (row && row.locked_until > now) throw new HttpError(429, 'Too many wrong attempts. Try again in 15 minutes.');

  const ok = await bcrypt.compare(password, hash || DUMMY_HASH);
  if (ok && hash) {
    await db('login_attempts').where({ key }).del();
    return;
  }
  const fails = row && now - row.updated_at < 900_000 ? row.fails + 1 : 1;
  await db('login_attempts')
    .insert({ key, fails, locked_until: fails >= 5 ? now + 900_000 : 0, updated_at: now })
    .onConflict('key')
    .merge();
  await audit(req, 'guest', null, 'login.failed', identity);
  throw new HttpError(401, 'Wrong login details');
}

export async function audit(req, role, actorId, action, detail = '') {
  await db('audit_logs').insert({
    actor_role: role,
    actor_id: actorId,
    action,
    detail: String(detail).slice(0, 250),
    ip: req.ip,
    created_at: Date.now(),
  });
}

export async function cleanup() {
  const now = Date.now();
  await db('sessions').where('expires_at', '<', now).del();
  await db('login_attempts').where('updated_at', '<', now - 86400_000).del();
}
