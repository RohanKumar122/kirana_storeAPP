// Seller portal. Every query is scoped to req.shop, which comes from the session only.
import express, { Router } from 'express';
import { z } from 'zod';
import { db, insert } from '../db/index.js';
import { config } from '../config.js';
import { HttpError, parse } from '../middleware/errors.js';
import { authLimiter, lookupLimiter } from '../middleware/security.js';
import { audit, endAllSessions, endSession, hashPassword, requireRole, startSession, verifyLogin } from '../services/auth.js';
import {
  barcode, email, id, istDayStart, paise, password, phone, saveImage, searchProducts, text, toList,
} from '../services/common.js';
import { ACTIVE, canMove, setStatus, withItems } from '../services/orders.js';

export const sellerRoutes = Router();

sellerRoutes.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ email, password: text(200) }), req.body);
  const seller = await db('sellers').where({ email: body.email }).first();
  await verifyLogin(req, `seller:${body.email}`, body.password, seller?.password_hash);
  if (seller.status !== 'active') throw new HttpError(403, 'Your account is suspended. Contact the administrator.');
  await startSession(res, 'seller', seller.id);
  await audit(req, 'seller', seller.id, 'login');
  res.json({ ok: true });
});

sellerRoutes.post('/logout', async (req, res) => {
  await endSession(req, res, 'seller');
  res.json({ ok: true });
});

sellerRoutes.use(requireRole('seller'));
sellerRoutes.use(async (req, res, next) => {
  req.features = toList(req.user.features);
  req.shop = await db('shops').where({ seller_id: req.user.id }).first();
  next();
});

const me = async (req) => ({
  user: {
    name: req.user.name, email: req.user.email, phone: req.user.phone,
    must_change_password: !!req.user.must_change_password,
    plan: req.user.plan_id ? (await db('plans').where({ id: req.user.plan_id }).first())?.name : null,
    plan_expires_at: req.user.plan_expires_at,
    product_limit: req.user.product_limit,
  },
  features: req.features,
  shop: req.shop,
});

sellerRoutes.get('/me', async (req, res) => res.json(await me(req)));

sellerRoutes.post('/password', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ current: text(200), next: password }), req.body);
  const row = await db('sellers').where({ id: req.user.id }).first();
  await verifyLogin(req, `seller:${row.email}`, body.current, row.password_hash);
  if (body.next === body.current) throw new HttpError(400, 'Choose a different password');
  await db('sellers').where({ id: row.id })
    .update({ password_hash: await hashPassword(body.next), must_change_password: false });
  await endAllSessions('seller', row.id);
  await startSession(res, 'seller', row.id);
  await audit(req, 'seller', row.id, 'password.changed');
  res.json({ ok: true });
});

// A temporary password set by the superadmin allows nothing else until it is changed.
sellerRoutes.use((req, res, next) => {
  if (req.user.must_change_password) throw new HttpError(403, 'Change your temporary password first');
  next();
});

const need = (feature) => (req, res, next) => {
  if (!req.features.includes(feature)) throw new HttpError(403, 'This feature is not in your plan');
  next();
};

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const shopSchema = z.strictObject({
  name: text(100, 2),
  owner_name: text(80, 2),
  tagline: text(140, 0),
  address: text(250, 0),
  area: text(80, 0),
  city: text(80, 0),
  pincode: z.string().regex(/^(\d{6})?$/, 'Pincode must be 6 digits'),
  phone,
  whatsapp: z.union([phone, z.literal('')]),
  upi_id: z.union([z.string().trim().regex(/^[\w.-]{2,60}@[A-Za-z]{2,20}$/, 'UPI ID looks like name@bank'), z.literal('')]),
  is_open: z.boolean(),
  open_time: hhmm,
  close_time: hhmm,
  slot_minutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  orders_per_slot: z.int().min(1).max(100),
  delivery_enabled: z.boolean(),
  delivery_fee_paise: paise,
  free_delivery_above_paise: paise,
  min_order_paise: paise,
}).partial();

sellerRoutes.patch('/shop', async (req, res) => {
  const { owner_name, ...body } = parse(shopSchema, req.body);
  if (body.delivery_enabled && !req.features.includes('delivery')) throw new HttpError(403, 'Delivery is not in your plan');
  const next = { ...req.shop, ...body };
  if (next.open_time >= next.close_time) throw new HttpError(400, 'Closing time must be after opening time');
  if (Object.keys(body).length) await db('shops').where({ id: req.shop.id }).update(body);
  if (owner_name) await db('sellers').where({ id: req.user.id }).update({ name: owner_name });
  await audit(req, 'seller', req.user.id, 'shop.updated', Object.keys(req.body).join(','));
  res.json({ ok: true });
});

const bigBody = express.json({ limit: '1500kb' });

sellerRoutes.post('/photo', bigBody, async (req, res) => {
  const body = parse(z.strictObject({ kind: z.enum(['owner', 'shop']), data: z.string() }), req.body);
  const url = await saveImage(body.data);
  await db('shops').where({ id: req.shop.id }).update({ [`${body.kind}_photo`]: url });
  res.json({ url });
});

// ---------- catalogue ----------
const visibleTo = (shopId) => (w) => w.where('p.status', 'approved').orWhere('p.created_by_shop_id', shopId);

const catalogueQuery = (shopId) =>
  db('products as p')
    .join('categories as c', 'c.id', 'p.category_id')
    .leftJoin('shop_products as sp', (j) => j.on('sp.product_id', 'p.id').andOnVal('sp.shop_id', shopId))
    .where(visibleTo(shopId))
    .select('p.id', 'p.name', 'p.name_hi', 'p.brand', 'p.unit_label', 'p.sold_by', 'p.barcode', 'p.image',
      'p.mrp_paise', 'p.category_id', db.raw('coalesce(p.icon, c.icon) as icon'), 'c.name as category', 'sp.id as listed_id');

sellerRoutes.get('/categories', async (req, res) => {
  res.json({ categories: await db('categories').orderBy('sort') });
});

sellerRoutes.get('/catalog', async (req, res) => {
  const q = parse(z.object({ q: text(60, 0).optional(), category: id.optional(), page: id.default(1) }), req.query);
  const query = catalogueQuery(req.shop.id).orderBy(['p.name', 'p.id']);
  if (q.category) query.where('p.category_id', q.category);
  else if (!q.q) query.join('shops as s', (j) => j.on('s.type', 'c.shop_type').andOnVal('s.id', req.shop.id));
  searchProducts(query, q.q);
  const rows = await query.limit(31).offset((q.page - 1) * 30);
  res.json({ products: rows.slice(0, 30), more: rows.length > 30 });
});

async function offLookup(code) {
  if (!config.barcodeLookup) return null;
  try {
    // Fixed host and digits-only path, so a user cannot redirect this request.
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,quantity`, {
      headers: { 'User-Agent': 'KiranaConnect/1.0' },
      signal: AbortSignal.timeout(3000),
    });
    const p = r.ok ? (await r.json()).product : null;
    if (!p?.product_name) return null;
    return {
      name: String(p.product_name).slice(0, 100),
      brand: String(p.brands || '').split(',')[0].slice(0, 60),
      unit_label: String(p.quantity || '').slice(0, 30),
    };
  } catch {
    return null;
  }
}

sellerRoutes.get('/barcode/:code', lookupLimiter, need('barcode_scanner'), async (req, res) => {
  const code = parse(barcode, req.params.code);
  const product = await catalogueQuery(req.shop.id)
    .where('p.barcode', code)
    .orderByRaw("case when p.status = 'approved' then 0 else 1 end")
    .first();
  res.json(product ? { product } : { product: null, suggestion: await offLookup(code) });
});

// ---------- the shop's own products ----------
const listing = z.strictObject({
  price_paise: paise.min(1),
  mrp_paise: paise.default(0),
  stock_qty: z.int().min(0).max(10_000_000).default(0),
  track_stock: z.boolean().default(true),
});

async function assertRoom(trx, req, adding) {
  const { n } = await trx('shop_products').where({ shop_id: req.shop.id }).count({ n: '*' }).first();
  if (Number(n) + adding > req.user.product_limit) {
    throw new HttpError(403, `Your plan allows ${req.user.product_limit} products. Ask for an upgrade.`);
  }
}

function checkPrice(price, mrp) {
  if (mrp && price > mrp) throw new HttpError(400, 'Selling price cannot be more than MRP');
}

// Sort options are fixed lists of columns, so user input never reaches the SQL.
const LISTING_SORTS = {
  name: ['p.name', 'sp.id'],
  newest: [{ column: 'sp.id', order: 'desc' }],
  price_low: ['sp.price_paise', 'p.name', 'sp.id'],
  price_high: [{ column: 'sp.price_paise', order: 'desc' }, 'p.name', 'sp.id'],
  stock_low: [{ column: 'sp.track_stock', order: 'desc' }, 'sp.stock_qty', 'p.name', 'sp.id'],
};

sellerRoutes.get('/products', async (req, res) => {
  const q = parse(
    z.object({
      q: text(60, 0).optional(), filter: z.enum(['all', 'low', 'off']).default('all'), page: id.default(1),
      sort: z.enum(Object.keys(LISTING_SORTS)).default('name'),
    }),
    req.query,
  );
  const query = db('shop_products as sp')
    .join('products as p', 'p.id', 'sp.product_id')
    .join('categories as c', 'c.id', 'p.category_id')
    .where('sp.shop_id', req.shop.id)
    .select('sp.*', 'p.name', 'p.name_hi', 'p.brand', 'p.unit_label', 'p.sold_by', 'p.image', 'p.status', db.raw('coalesce(p.icon, c.icon) as icon'))
    .orderBy(LISTING_SORTS[q.sort]);
  if (q.filter === 'off') query.where('sp.is_available', false);
  if (q.filter === 'low') query.where('sp.track_stock', true).whereRaw('sp.stock_qty <= sp.low_stock_at');
  searchProducts(query, q.q);
  const rows = await query.limit(41).offset((q.page - 1) * 40);
  const { n } = await db('shop_products').where({ shop_id: req.shop.id }).count({ n: '*' }).first();
  res.json({ products: rows.slice(0, 40), more: rows.length > 40, total: Number(n) });
});

// Quick add: many catalogue products at once, only price and stock needed.
sellerRoutes.post('/products', async (req, res) => {
  const { items } = parse(
    z.strictObject({ items: z.array(listing.extend({ product_id: id })).min(1).max(100) }),
    req.body,
  );
  await db.transaction(async (trx) => {
    await assertRoom(trx, req, items.length);
    for (const item of items) {
      checkPrice(item.price_paise, item.mrp_paise);
      const product = await trx('products as p').where('p.id', item.product_id).where(visibleTo(req.shop.id)).first();
      if (!product) throw new HttpError(404, 'Product not found');
      await trx('shop_products').insert({
        ...item,
        shop_id: req.shop.id,
        low_stock_at: product.sold_by === 'weight' ? 2000 : 5,
        updated_at: Date.now(),
      });
    }
  });
  res.status(201).json({ added: items.length });
});

// A product missing from the catalogue. Visible to this shop at once, to others after approval.
sellerRoutes.post('/custom-products', bigBody, need('custom_products'), async (req, res) => {
  const body = parse(
    listing.extend({
      category_id: id,
      name: text(100, 2),
      name_hi: text(100, 0).default(''),
      brand: text(60, 0).default(''),
      unit_label: text(30),
      sold_by: z.enum(['unit', 'weight']),
      barcode: z.union([barcode, z.literal('')]).default(''),
      image_data: z.string().optional(),
    }),
    req.body,
  );
  const { price_paise, mrp_paise, stock_qty, track_stock, image_data, ...product } = body;
  checkPrice(price_paise, mrp_paise);
  if (!(await db('categories').where({ id: product.category_id }).first())) throw new HttpError(400, 'Unknown category');
  await assertRoom(db, req, 1);
  const image = image_data ? await saveImage(image_data) : null;
  await db.transaction(async (trx) => {
    const productId = await insert(trx, 'products', {
      ...product, barcode: product.barcode || null, image, mrp_paise,
      status: 'pending', created_by_shop_id: req.shop.id, created_at: Date.now(),
    });
    await trx('shop_products').insert({
      shop_id: req.shop.id, product_id: productId, price_paise, mrp_paise, stock_qty, track_stock,
      low_stock_at: product.sold_by === 'weight' ? 2000 : 5, updated_at: Date.now(),
    });
  });
  res.status(201).json({ ok: true });
});

async function ownListing(req) {
  const row = await db('shop_products').where({ id: parse(id, req.params.id), shop_id: req.shop.id }).first();
  if (!row) throw new HttpError(404, 'Product not found');
  return row;
}

sellerRoutes.patch('/products/:id', async (req, res) => {
  const body = parse(
    z.strictObject({
      price_paise: paise.min(1), mrp_paise: paise, stock_qty: z.int().min(0).max(10_000_000),
      track_stock: z.boolean(), is_available: z.boolean(),
    }).partial(),
    req.body,
  );
  const row = await ownListing(req);
  checkPrice(body.price_paise ?? row.price_paise, body.mrp_paise ?? row.mrp_paise);
  await db('shop_products').where({ id: row.id }).update({ ...body, updated_at: Date.now() });
  res.json({ ok: true });
});

sellerRoutes.delete('/products/:id', async (req, res) => {
  const row = await ownListing(req);
  await db('shop_products').where({ id: row.id }).del();
  res.json({ ok: true });
});

// ---------- orders ----------
const shopOrders = (req) =>
  db('orders as o')
    .join('customers as c', 'c.id', 'o.customer_id')
    .where('o.shop_id', req.shop.id)
    // pickup_code is deliberately not selected: the customer must tell it at handover.
    .select('o.id', 'o.code', 'o.fulfilment', 'o.status', 'o.payment_method', 'o.payment_status', 'o.upi_ref',
      'o.slot_start', 'o.address', 'o.note', 'o.total_paise', 'o.delivery_fee_paise', 'o.created_at',
      'c.name as customer_name', 'c.phone as customer_phone');

sellerRoutes.get('/orders', async (req, res) => {
  const { view } = parse(z.object({ view: z.enum(['active', 'done']).default('active') }), req.query);
  const query = shopOrders(req);
  if (view === 'active') query.whereIn('o.status', ACTIVE).orderByRaw('coalesce(o.slot_start, o.created_at)').limit(100);
  else query.whereNotIn('o.status', ACTIVE).orderBy('o.id', 'desc').limit(50);
  res.json({ orders: await withItems(await query) });
});

async function ownOrder(req) {
  const order = await db('orders').where({ id: parse(id, req.params.id), shop_id: req.shop.id }).first();
  if (!order) throw new HttpError(404, 'Order not found');
  return order;
}

sellerRoutes.post('/orders/:id/status', async (req, res) => {
  const body = parse(
    z.strictObject({
      status: z.enum(['accepted', 'ready', 'out_for_delivery', 'completed', 'rejected']),
      pickup_code: z.string().max(4).optional(),
    }),
    req.body,
  );
  const order = await ownOrder(req);
  if (!canMove(order, body.status)) throw new HttpError(409, 'That step is not allowed now');
  if (body.status === 'completed' && body.pickup_code !== order.pickup_code) {
    // Limit guessing of the 4 digit code.
    await audit(req, 'seller', req.user.id, 'pickup_code.wrong', order.code);
    const { n } = await db('audit_logs').where({ action: 'pickup_code.wrong', detail: order.code }).count({ n: '*' }).first();
    if (Number(n) > 10) throw new HttpError(429, 'Too many wrong codes. Contact the administrator.');
    throw new HttpError(400, 'Wrong pickup code. Ask the customer for the 4 digit code.');
  }
  await setStatus(order, body.status);
  if (body.status === 'completed' && order.payment_method === 'cash') {
    await db('orders').where({ id: order.id }).update({ payment_status: 'paid' });
  }
  res.json({ ok: true });
});

sellerRoutes.post('/orders/:id/payment-received', async (req, res) => {
  const order = await ownOrder(req);
  if (['cancelled', 'rejected'].includes(order.status)) throw new HttpError(409, 'Order is closed');
  await db('orders').where({ id: order.id }).update({ payment_status: 'paid', updated_at: Date.now() });
  await audit(req, 'seller', req.user.id, 'payment.confirmed', order.code);
  res.json({ ok: true });
});

sellerRoutes.get('/insights', need('insights'), async (req, res) => {
  const today = istDayStart(Date.now());
  const from = today - 6 * 86400_000;
  const orders = await db('orders')
    .where({ shop_id: req.shop.id, status: 'completed' })
    .where('created_at', '>=', from)
    .select('created_at', 'total_paise', 'customer_id');
  const days = Array.from({ length: 7 }, (_, i) => {
    const start = from + i * 86400_000;
    const list = orders.filter((o) => o.created_at >= start && o.created_at < start + 86400_000);
    return { day: start, orders: list.length, sales_paise: list.reduce((s, o) => s + o.total_paise, 0) };
  });
  const top = await db('order_items as i')
    .join('orders as o', 'o.id', 'i.order_id')
    .where({ 'o.shop_id': req.shop.id, 'o.status': 'completed' })
    .where('o.created_at', '>=', today - 29 * 86400_000)
    .groupBy('i.name', 'i.unit_label')
    .select('i.name', 'i.unit_label')
    .sum({ sales_paise: 'i.line_total_paise' })
    .orderBy('sales_paise', 'desc')
    .limit(5);
  res.json({ days, top, customers: new Set(orders.map((o) => o.customer_id)).size });
});

// ---------- workers (staff) ----------
// Only when the superadmin has switched on staff_access for this seller. Workers can see and pack orders.
const MAX_STAFF = 20;
const STAFF_COLUMNS = ['id', 'name', 'phone', 'status', 'created_at'];
const ownStaff = async (req) => {
  const row = await db('staff').where({ id: parse(id, req.params.id), seller_id: req.user.id }).first();
  if (!row) throw new HttpError(404, 'Worker not found');
  return row;
};

sellerRoutes.get('/staff', need('staff_access'), async (req, res) => {
  res.json({ staff: await db('staff').where({ seller_id: req.user.id }).select(STAFF_COLUMNS).orderBy('id') });
});

sellerRoutes.post('/staff', authLimiter, need('staff_access'), async (req, res) => {
  const body = parse(z.strictObject({ name: text(80, 2), phone, password }), req.body);
  const { n } = await db('staff').where({ seller_id: req.user.id }).count({ n: '*' }).first();
  if (Number(n) >= MAX_STAFF) throw new HttpError(409, `You can add up to ${MAX_STAFF} workers`);
  if (await db('staff').where({ phone: body.phone }).first()) throw new HttpError(409, 'This mobile number is already used by a worker');
  const staffId = await insert(db, 'staff', {
    seller_id: req.user.id, name: body.name, phone: body.phone,
    password_hash: await hashPassword(body.password), status: 'active', created_at: Date.now(),
  });
  await audit(req, 'seller', req.user.id, 'staff.created', `${staffId} ${body.phone}`);
  res.status(201).json({ ok: true });
});

sellerRoutes.patch('/staff/:id', authLimiter, need('staff_access'), async (req, res) => {
  const body = parse(z.strictObject({ status: z.enum(['active', 'disabled']).optional(), password: password.optional() }), req.body);
  const worker = await ownStaff(req);
  const patch = {};
  if (body.status) patch.status = body.status;
  if (body.password) patch.password_hash = await hashPassword(body.password);
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to change');
  await db('staff').where({ id: worker.id }).update(patch);
  // Disabling or a new password signs the worker out everywhere.
  await endAllSessions('staff', worker.id);
  await audit(req, 'seller', req.user.id, 'staff.updated', `${worker.id} ${Object.keys(patch).join(',')}`);
  res.json({ ok: true });
});

sellerRoutes.delete('/staff/:id', need('staff_access'), async (req, res) => {
  const worker = await ownStaff(req);
  await endAllSessions('staff', worker.id);
  await db('staff').where({ id: worker.id }).del();
  await audit(req, 'seller', req.user.id, 'staff.removed', String(worker.id));
  res.json({ ok: true });
});
