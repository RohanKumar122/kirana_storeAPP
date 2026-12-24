import { Router } from 'express';
import { z } from 'zod';
import { db, insert } from '../db/index.js';
import { HttpError, parse } from '../middleware/errors.js';
import { authLimiter, orderLimiter } from '../middleware/security.js';
import { audit, endAllSessions, endSession, hashPassword, requireRole, startSession, verifyLogin } from '../services/auth.js';
import { id, password, phone, text, toList } from '../services/common.js';
import { placeOrder, setStatus, withItems } from '../services/orders.js';
import { publicShop, shopQuery } from './public.js';

export const customerRoutes = Router();
const profile = ({ id: cid, name, phone: p, address }) => ({ id: cid, name, phone: p, address });

customerRoutes.post('/register', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ name: text(80, 2), phone, password }), req.body);
  if (await db('customers').where({ phone: body.phone }).first()) {
    throw new HttpError(409, 'This number is already registered. Please sign in.');
  }
  const cid = await insert(db, 'customers', {
    name: body.name, phone: body.phone, password_hash: await hashPassword(body.password), created_at: Date.now(),
  });
  await startSession(res, 'customer', cid);
  res.status(201).json({ user: profile({ id: cid, ...body, address: '' }) });
});

customerRoutes.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ phone, password: text(200) }), req.body);
  const user = await db('customers').where({ phone: body.phone }).first();
  await verifyLogin(req, `customer:${body.phone}`, body.password, user?.password_hash);
  await startSession(res, 'customer', user.id);
  res.json({ user: profile(user) });
});

customerRoutes.post('/logout', async (req, res) => {
  await endSession(req, res, 'customer');
  res.json({ ok: true });
});

customerRoutes.use(requireRole('customer'));

customerRoutes.get('/me', (req, res) => res.json({ user: profile(req.user) }));

customerRoutes.patch('/me', async (req, res) => {
  const body = parse(z.strictObject({ name: text(80, 2), address: text(250, 0) }), req.body);
  await db('customers').where({ id: req.user.id }).update(body);
  res.json({ user: profile({ ...req.user, ...body }) });
});

customerRoutes.post('/password', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ current: text(200), next: password }), req.body);
  const row = await db('customers').where({ id: req.user.id }).first();
  await verifyLogin(req, `customer:${row.phone}`, body.current, row.password_hash);
  await db('customers').where({ id: row.id }).update({ password_hash: await hashPassword(body.next) });
  await endAllSessions('customer', row.id);
  await startSession(res, 'customer', row.id);
  await audit(req, 'customer', row.id, 'password.changed');
  res.json({ ok: true });
});

customerRoutes.post('/orders', orderLimiter, async (req, res) => {
  const body = parse(
    z.strictObject({
      shop_id: id,
      client_ref: z.string().regex(/^[A-Za-z0-9-]{8,40}$/),
      fulfilment: z.enum(['pickup', 'delivery']),
      payment_method: z.enum(['cash', 'upi']),
      slot_start: z.int().optional(),
      address: text(250, 0).optional(),
      note: text(200, 0).optional(),
      items: z.array(z.strictObject({ shop_product_id: id, qty: z.int().positive().max(25_000) })).min(1).max(60),
    }),
    req.body,
  );
  const orderId = await placeOrder(req.user, body);
  res.status(201).json({ id: orderId });
});

const myOrders = (req) =>
  db('orders as o')
    .join('shops as s', 's.id', 'o.shop_id')
    .join('sellers as u', 'u.id', 's.seller_id')
    .where('o.customer_id', req.user.id)
    .select('u.features as shop_features','o.*', 's.name as shop_name', 's.slug as shop_slug', 's.phone as shop_phone',
      's.whatsapp as shop_whatsapp', 's.upi_id as shop_upi', 's.address as shop_address');

customerRoutes.get('/orders', async (req, res) => {
  const rows = await myOrders(req).orderBy('o.id', 'desc').limit(30);
  res.json({ orders: await withItems(rows.map(visible)) });
});

// Contact and payment handles are shown only if the shop's plan includes them.
const visible = ({ shop_features, ...o }) => {
  const has = toList(shop_features);
  return {
    ...o,
    shop_whatsapp: has.includes('whatsapp') ? o.shop_whatsapp : null,
    shop_upi: has.includes('upi_payment') ? o.shop_upi : null,
  };
};

async function ownOrder(req) {
  const order = await myOrders(req).where('o.id', parse(id, req.params.id)).first();
  if (!order) throw new HttpError(404, 'Order not found');
  return order;
}

customerRoutes.post('/orders/:id/cancel', async (req, res) => {
  const order = await ownOrder(req);
  if (order.status !== 'placed') throw new HttpError(409, 'The shop already accepted this order. Please call the shop.');
  await setStatus(order, 'cancelled');
  res.json({ ok: true });
});

// The customer reports a UPI payment; only the seller can mark it as received.
customerRoutes.post('/orders/:id/paid', async (req, res) => {
  const { upi_ref } = parse(z.strictObject({ upi_ref: z.string().trim().regex(/^[A-Za-z0-9]{6,40}$/, 'Enter the UPI reference number') }), req.body);
  const order = await ownOrder(req);
  if (order.payment_method !== 'upi' || order.payment_status === 'paid' || ['cancelled', 'rejected'].includes(order.status)) {
    throw new HttpError(409, 'Payment cannot be updated for this order');
  }
  await db('orders').where({ id: order.id }).update({ upi_ref, payment_status: 'claimed', updated_at: Date.now() });
  res.json({ ok: true });
});

// ---------- favourite (pinned) shops ----------
// Always scoped to the signed-in customer; shown at the top of the shop list.
const MAX_FAVORITES = 50;

customerRoutes.get('/favorites', async (req, res) => {
  const rows = await shopQuery()
    .join('favorite_shops as f', 'f.shop_id', 's.id')
    .where('f.customer_id', req.user.id)
    .orderBy('f.created_at', 'desc');
  res.json({ shops: rows.map(publicShop) });
});

customerRoutes.put('/favorites/:shopId', async (req, res) => {
  const shopId = parse(id, req.params.shopId);
  const shop = await shopQuery().where('s.id', shopId).first();
  if (!shop) throw new HttpError(404, 'Shop not found');
  const { n } = await db('favorite_shops').where({ customer_id: req.user.id }).count({ n: '*' }).first();
  if (Number(n) >= MAX_FAVORITES) throw new HttpError(409, `You can pin up to ${MAX_FAVORITES} shops`);
  await db('favorite_shops')
    .insert({ customer_id: req.user.id, shop_id: shopId, created_at: Date.now() })
    .onConflict(['customer_id', 'shop_id'])
    .ignore();
  res.json({ ok: true });
});

customerRoutes.delete('/favorites/:shopId', async (req, res) => {
  const shopId = parse(id, req.params.shopId);
  await db('favorite_shops').where({ customer_id: req.user.id, shop_id: shopId }).del();
  res.json({ ok: true });
});
