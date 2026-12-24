// Superadmin ("Rohan"): sellers, features, plans, catalogue approval, analytics.
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, insert } from '../db/index.js';
import { config } from '../config.js';
import { HttpError, parse } from '../middleware/errors.js';
import { authLimiter } from '../middleware/security.js';
import { audit, endAllSessions, endSession, hashPassword, requireRole, startSession, verifyLogin } from '../services/auth.js';
import { FEATURES, SHOP_TYPES, email, id, istDayStart, paise, phone, text, toList } from '../services/common.js';

export const adminRoutes = Router();

adminRoutes.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ email, password: text(200) }), req.body);
  const match = body.email === config.superadmin.email;
  await verifyLogin(req, `super:${body.email}`, body.password, match ? config.superadmin.passwordHash : null);
  await startSession(res, 'superadmin', 0);
  await audit(req, 'superadmin', 0, 'login');
  res.json({ ok: true });
});

adminRoutes.post('/logout', async (req, res) => {
  await endSession(req, res, 'superadmin');
  res.json({ ok: true });
});

adminRoutes.use(requireRole('superadmin'));
const log = (req, action, detail) => audit(req, 'superadmin', 0, action, detail);

adminRoutes.get('/me', (req, res) => res.json({ user: req.user, features: FEATURES }));

export function slugify(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'shop';
  return `${base}-${crypto.randomBytes(2).toString('hex')}`;
}

const tempPassword = () => crypto.randomBytes(9).toString('base64url');
const features = z.array(z.enum(FEATURES)).max(FEATURES.length).transform((f) => [...new Set(f)]);

adminRoutes.get('/analytics', async (req, res) => {
  const now = Date.now();
  const today = istDayStart(now);
  const from30 = today - 29 * 86400_000;
  const count = async (table) => Number((await db(table).count({ n: '*' }).first()).n);

  const recent = await db('orders')
    .where('created_at', '>=', from30)
    .select('shop_id', 'customer_id', 'created_at', 'total_paise', 'status');
  const good = recent.filter((o) => !['cancelled', 'rejected'].includes(o.status));
  const sum = (list) => list.reduce((s, o) => s + o.total_paise, 0);
  const days = Array.from({ length: 30 }, (_, i) => {
    const start = from30 + i * 86400_000;
    const list = good.filter((o) => o.created_at >= start && o.created_at < start + 86400_000);
    return { day: start, orders: list.length, sales_paise: sum(list) };
  });

  const plans = await db('plans').orderBy('price_paise');
  const shops = await db('shops as s')
    .join('sellers as u', 'u.id', 's.seller_id')
    .select('s.id', 's.name', 's.type', 'u.id as seller_id', 'u.plan_id', 'u.plan_expires_at');
  const productCounts = new Map(
    (await db('shop_products').groupBy('shop_id').select('shop_id').count({ n: '*' })).map((r) => [r.shop_id, Number(r.n)]),
  );
  const usage = shops.map((shop) => {
    const list = good.filter((o) => o.shop_id === shop.id);
    const products = productCounts.get(shop.id) || 0;
    const fit = plans.find((p) => list.length <= p.monthly_order_limit && products <= p.product_limit) || plans.at(-1);
    return {
      ...shop,
      products,
      orders: list.length,
      sales_paise: sum(list),
      customers: new Set(list.map((o) => o.customer_id)).size,
      plan: plans.find((p) => p.id === shop.plan_id) || null,
      suggested: fit || null,
      expired: !!shop.plan_expires_at && shop.plan_expires_at < now,
    };
  }).sort((a, b) => b.orders - a.orders);

  res.json({
    totals: {
      shops: shops.length,
      customers: await count('customers'),
      orders_all: await count('orders'),
      orders_30d: good.length,
      sales_30d_paise: sum(good),
      active_customers_30d: new Set(good.map((o) => o.customer_id)).size,
      cancelled_30d: recent.length - good.length,
      monthly_revenue_paise: usage.reduce((s, u) => s + (u.plan && !u.expired ? u.plan.price_paise : 0), 0),
    },
    days,
    usage,
  });
});

adminRoutes.get('/sellers', async (req, res) => {
  const rows = await db('sellers as u')
    .leftJoin('shops as s', 's.seller_id', 'u.id')
    .select('u.id', 'u.name', 'u.email', 'u.phone', 'u.status', 'u.plan_id', 'u.plan_expires_at', 'u.features',
      'u.product_limit', 's.name as shop_name', 's.slug', 's.type', 's.city')
    .orderBy('u.id', 'desc');
  res.json({ sellers: rows.map((r) => ({ ...r, features: toList(r.features) })) });
});

adminRoutes.post('/sellers', async (req, res) => {
  const body = parse(
    z.strictObject({
      name: text(80, 2), email, phone, shop_name: text(100, 2), type: z.enum(SHOP_TYPES),
      city: text(80, 0).default(''), plan_id: id,
    }),
    req.body,
  );
  const plan = await db('plans').where({ id: body.plan_id }).first();
  if (!plan) throw new HttpError(400, 'Unknown plan');
  const taken = await db('sellers').where({ email: body.email }).orWhere({ phone: body.phone }).first();
  if (taken) throw new HttpError(409, 'A seller with this email or phone already exists');
  const password = tempPassword();
  const hash = await hashPassword(password);
  await db.transaction(async (trx) => {
    const sellerId = await insert(trx, 'sellers', {
      name: body.name, email: body.email, phone: body.phone, password_hash: hash,
      plan_id: plan.id, product_limit: plan.product_limit, features: plan.features,
      plan_expires_at: Date.now() + 30 * 86400_000, created_at: Date.now(),
    });
    await trx('shops').insert({
      seller_id: sellerId, name: body.shop_name, slug: slugify(body.shop_name), type: body.type,
      city: body.city, phone: body.phone, whatsapp: body.phone, created_at: Date.now(),
    });
  });
  await log(req, 'seller.created', body.email);
  res.status(201).json({ password });
});

async function findSeller(req) {
  const seller = await db('sellers').where({ id: parse(id, req.params.id) }).first();
  if (!seller) throw new HttpError(404, 'Seller not found');
  return seller;
}

adminRoutes.patch('/sellers/:id', async (req, res) => {
  const body = parse(
    z.strictObject({
      status: z.enum(['active', 'suspended']),
      features,
      product_limit: z.int().min(1).max(100_000),
      plan_id: id,
      extend_days: z.int().min(1).max(730),
    }).partial(),
    req.body,
  );
  const seller = await findSeller(req);
  const { extend_days, ...patch } = body;
  if (patch.plan_id && patch.plan_id !== seller.plan_id) {
    // Changing the plan applies its features and limit; they can be fine tuned afterwards.
    const plan = await db('plans').where({ id: patch.plan_id }).first();
    if (!plan) throw new HttpError(400, 'Unknown plan');
    patch.features = patch.features ?? toList(plan.features);
    patch.product_limit = patch.product_limit ?? plan.product_limit;
  }
  if (patch.features) patch.features = JSON.stringify(patch.features);
  if (extend_days) patch.plan_expires_at = Math.max(seller.plan_expires_at || 0, Date.now()) + extend_days * 86400_000;
  if (Object.keys(patch).length) await db('sellers').where({ id: seller.id }).update(patch);
  if (patch.status === 'suspended') await endAllSessions('seller', seller.id);
  await log(req, 'seller.updated', `${seller.email} ${JSON.stringify(body)}`);
  res.json({ ok: true });
});

adminRoutes.post('/sellers/:id/reset-password', async (req, res) => {
  const seller = await findSeller(req);
  const password = tempPassword();
  await db('sellers').where({ id: seller.id })
    .update({ password_hash: await hashPassword(password), must_change_password: true });
  await endAllSessions('seller', seller.id);
  await log(req, 'seller.password_reset', seller.email);
  res.json({ password });
});

const planSchema = z.strictObject({
  name: text(60, 2),
  price_paise: paise,
  product_limit: z.int().min(1).max(100_000),
  monthly_order_limit: z.int().min(1).max(10_000_000),
  features,
});
const planRow = (p) => ({ ...p, features: JSON.stringify(p.features) });

adminRoutes.get('/plans', async (req, res) => {
  const plans = await db('plans').orderBy('price_paise');
  res.json({ plans: plans.map((p) => ({ ...p, features: toList(p.features) })) });
});
adminRoutes.post('/plans', async (req, res) => {
  const body = parse(planSchema, req.body);
  await db('plans').insert(planRow(body));
  await log(req, 'plan.created', body.name);
  res.status(201).json({ ok: true });
});
adminRoutes.put('/plans/:id', async (req, res) => {
  const body = parse(planSchema, req.body);
  await db('plans').where({ id: parse(id, req.params.id) }).update(planRow(body));
  await log(req, 'plan.updated', body.name);
  res.json({ ok: true });
});

adminRoutes.get('/catalog/pending', async (req, res) => {
  const products = await db('products as p')
    .join('categories as c', 'c.id', 'p.category_id')
    .leftJoin('shops as s', 's.id', 'p.created_by_shop_id')
    .where('p.status', 'pending')
    .select('p.*', 'c.name as category', db.raw('coalesce(p.icon, c.icon) as icon'), 's.name as shop_name')
    .orderBy('p.id')
    .limit(100);
  res.json({ products });
});

adminRoutes.post('/catalog/:id', async (req, res) => {
  const { status } = parse(z.strictObject({ status: z.enum(['approved', 'rejected']) }), req.body);
  const product = await db('products').where({ id: parse(id, req.params.id), status: 'pending' }).first();
  if (!product) throw new HttpError(404, 'Product not found');
  if (status === 'approved' && product.barcode
      && (await db('products').where({ barcode: product.barcode, status: 'approved' }).first())) {
    throw new HttpError(409, 'An approved product already has this barcode');
  }
  await db('products').where({ id: product.id }).update({ status });
  await log(req, `catalog.${status}`, product.name);
  res.json({ ok: true });
});

adminRoutes.get('/audit', async (req, res) => {
  res.json({ logs: await db('audit_logs').orderBy('id', 'desc').limit(100) });
});
