// Shop workers: see the orders to pack and mark them packed. Nothing else.
// Access depends on the seller being active AND the superadmin keeping staff_access on for that seller.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { HttpError, parse } from '../middleware/errors.js';
import { authLimiter } from '../middleware/security.js';
import { audit, endSession, requireRole, startSession, verifyLogin } from '../services/auth.js';
import { id, phone, text, toList } from '../services/common.js';
import { canMove, setStatus, withItems } from '../services/orders.js';

export const staffRoutes = Router();

async function employer(sellerId) {
  const seller = await db('sellers').where({ id: sellerId }).first();
  if (!seller || seller.status !== 'active') throw new HttpError(403, 'This shop account is not active');
  if (!toList(seller.features).includes('staff_access')) throw new HttpError(403, 'Worker access is turned off for this shop');
  const shop = await db('shops').where({ seller_id: seller.id }).first();
  if (!shop) throw new HttpError(403, 'Shop not found');
  return shop;
}

staffRoutes.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.strictObject({ phone, password: text(200) }), req.body);
  const worker = await db('staff').where({ phone: body.phone }).first();
  await verifyLogin(req, `staff:${body.phone}`, body.password, worker?.password_hash);
  if (worker.status !== 'active') throw new HttpError(403, 'Your access is turned off. Ask the shop owner.');
  await employer(worker.seller_id);
  await startSession(res, 'staff', worker.id);
  await audit(req, 'staff', worker.id, 'login');
  res.json({ ok: true });
});

staffRoutes.post('/logout', async (req, res) => {
  await endSession(req, res, 'staff');
  res.json({ ok: true });
});

staffRoutes.use(requireRole('staff'));
staffRoutes.use(async (req, res, next) => {
  req.shop = await employer(req.user.seller_id);
  next();
});

staffRoutes.get('/me', (req, res) => {
  res.json({ user: { name: req.user.name, phone: req.user.phone }, shop: { name: req.shop.name, type: req.shop.type } });
});

// Only what packing needs: no phone numbers, addresses, payment details or pickup codes.
const PACK_STATUSES = ['placed', 'accepted', 'ready'];

staffRoutes.get('/orders', async (req, res) => {
  const rows = await db('orders as o')
    .join('customers as c', 'c.id', 'o.customer_id')
    .where('o.shop_id', req.shop.id)
    .whereIn('o.status', PACK_STATUSES)
    .select('o.id', 'o.code', 'o.status', 'o.fulfilment', 'o.slot_start', 'o.note', 'o.created_at', 'c.name as customer_name')
    .orderByRaw('coalesce(o.slot_start, o.created_at)')
    .limit(100);
  const orders = await withItems(rows);
  res.json({
    orders: orders.map(({ customer_name, items, ...o }) => ({
      ...o,
      customer_name: String(customer_name).split(' ')[0],
      items: items.map(({ id: itemId, name, unit_label, qty, sold_by }) => ({ id: itemId, name, unit_label, qty, sold_by })),
    })),
  });
});

staffRoutes.post('/orders/:id/packed', async (req, res) => {
  const order = await db('orders').where({ id: parse(id, req.params.id), shop_id: req.shop.id }).first();
  if (!order) throw new HttpError(404, 'Order not found');
  if (order.status !== 'accepted' || !canMove(order, 'ready')) throw new HttpError(409, 'Only accepted orders can be marked packed');
  await setStatus(order, 'ready');
  await audit(req, 'staff', req.user.id, 'order.packed', order.code);
  res.json({ ok: true });
});
