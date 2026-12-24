import crypto from 'node:crypto';
import { db, insert } from '../db/index.js';
import { HttpError } from '../middleware/errors.js';
import { makeSlots, toList } from './common.js';

export const ACTIVE = ['placed', 'accepted', 'ready', 'out_for_delivery'];

// Allowed moves made by the seller.
const NEXT = {
  pickup: { placed: ['accepted', 'rejected'], accepted: ['ready', 'rejected'], ready: ['completed', 'rejected'] },
  delivery: {
    placed: ['accepted', 'rejected'],
    accepted: ['ready', 'rejected'],
    ready: ['out_for_delivery', 'rejected'],
    out_for_delivery: ['completed', 'rejected'],
  },
};
export const canMove = (order, to) => NEXT[order.fulfilment][order.status]?.includes(to) ?? false;

export const lineTotal = (price, qty, soldBy) => Math.round((price * qty) / (soldBy === 'weight' ? 1000 : 1));

export async function slotCounts(shopId, slots, trx = db) {
  if (!slots.length) return new Map();
  const rows = await trx('orders')
    .select('slot_start')
    .count({ n: '*' })
    .where({ shop_id: shopId })
    .whereIn('slot_start', slots)
    .whereNotIn('status', ['cancelled', 'rejected'])
    .groupBy('slot_start');
  return new Map(rows.map((r) => [r.slot_start, Number(r.n)]));
}

// Prices, fees and totals are always computed here; nothing from the client is trusted.
export async function placeOrder(customer, input) {
  return db.transaction(async (trx) => {
    const repeat = await trx('orders').where({ customer_id: customer.id, client_ref: input.client_ref }).first();
    if (repeat) return repeat.id;

    // Row lock (PostgreSQL) serialises orders of one shop so slot capacity cannot be overbooked.
    const shop = await trx('shops').where({ id: input.shop_id }).forUpdate().first();
    const seller = shop && (await trx('sellers').where({ id: shop.seller_id }).first());
    if (!shop || seller.status !== 'active') throw new HttpError(404, 'Shop not found');
    if (!shop.is_open) throw new HttpError(409, 'This shop is not taking orders right now');
    const features = toList(seller.features);

    const open = await trx('orders')
      .where({ customer_id: customer.id, shop_id: shop.id })
      .whereIn('status', ACTIVE)
      .count({ n: '*' })
      .first();
    if (Number(open.n) >= 3) throw new HttpError(429, 'You already have 3 open orders at this shop');

    if (input.fulfilment === 'delivery') {
      if (!shop.delivery_enabled || !features.includes('delivery')) throw new HttpError(409, 'Delivery is not available');
      if (!input.address) throw new HttpError(400, 'Delivery address is required');
    } else {
      if (!makeSlots(shop).includes(input.slot_start)) throw new HttpError(409, 'Please choose another pickup time');
      const counts = await slotCounts(shop.id, [input.slot_start], trx);
      if ((counts.get(input.slot_start) || 0) >= shop.orders_per_slot) {
        throw new HttpError(409, 'That pickup time is full. Please choose another.');
      }
    }
    if (input.payment_method === 'upi' && !(shop.upi_id && features.includes('upi_payment'))) {
      throw new HttpError(409, 'This shop does not accept UPI in the app');
    }

    const qtyById = new Map(input.items.map((i) => [i.shop_product_id, i.qty]));
    if (qtyById.size !== input.items.length) throw new HttpError(400, 'Duplicate items in cart');
    const rows = await trx('shop_products as sp')
      .join('products as p', 'p.id', 'sp.product_id')
      .select('sp.*', 'p.name', 'p.unit_label', 'p.sold_by')
      .where('sp.shop_id', shop.id)
      .whereIn('sp.id', [...qtyById.keys()])
      .orderBy('sp.id');
    if (rows.length !== qtyById.size) throw new HttpError(409, 'Some items are no longer sold here');

    const items = [];
    for (const row of rows) {
      const qty = qtyById.get(row.id);
      if (!row.is_available) throw new HttpError(409, `${row.name} is not available`);
      const max = row.sold_by === 'weight' ? 25_000 : 50;
      if (qty > max || (row.sold_by === 'weight' && (qty < 250 || qty % 250))) {
        throw new HttpError(400, `Invalid quantity for ${row.name}`);
      }
      if (row.track_stock) {
        // Atomic: succeeds only while enough stock remains.
        const done = await trx('shop_products')
          .where({ id: row.id })
          .where('stock_qty', '>=', qty)
          .decrement('stock_qty', qty);
        if (!done) throw new HttpError(409, `Not enough stock of ${row.name}`);
      }
      items.push({
        shop_product_id: row.id,
        name: row.name,
        unit_label: row.unit_label,
        sold_by: row.sold_by,
        qty,
        price_paise: row.price_paise,
        line_total_paise: lineTotal(row.price_paise, qty, row.sold_by),
      });
    }

    const subtotal = items.reduce((sum, i) => sum + i.line_total_paise, 0);
    if (subtotal < shop.min_order_paise) throw new HttpError(409, `Minimum order is ₹${shop.min_order_paise / 100}`);
    const free = shop.free_delivery_above_paise && subtotal >= shop.free_delivery_above_paise;
    const fee = input.fulfilment === 'delivery' && !free ? shop.delivery_fee_paise : 0;
    const now = Date.now();

    const orderId = await insert(trx, 'orders', {
      code: `KC${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      shop_id: shop.id,
      customer_id: customer.id,
      client_ref: input.client_ref,
      fulfilment: input.fulfilment,
      status: 'placed',
      payment_method: input.payment_method,
      payment_status: 'unpaid',
      pickup_code: String(crypto.randomInt(0, 10000)).padStart(4, '0'),
      slot_start: input.fulfilment === 'pickup' ? input.slot_start : null,
      address: input.fulfilment === 'delivery' ? input.address : null,
      note: input.note || null,
      subtotal_paise: subtotal,
      delivery_fee_paise: fee,
      total_paise: subtotal + fee,
      created_at: now,
      updated_at: now,
    });
    await trx('order_items').insert(items.map((i) => ({ ...i, order_id: orderId })));
    return orderId;
  });
}

// Changes status only if nobody else changed it first; returns stock on cancel/reject.
export async function setStatus(order, to) {
  await db.transaction(async (trx) => {
    const changed = await trx('orders')
      .where({ id: order.id, status: order.status })
      .update({ status: to, updated_at: Date.now() });
    if (!changed) throw new HttpError(409, 'Order was just updated. Refresh and try again.');
    if (to === 'cancelled' || to === 'rejected') {
      for (const item of await trx('order_items').where({ order_id: order.id })) {
        await trx('shop_products')
          .where({ id: item.shop_product_id, track_stock: true })
          .increment('stock_qty', item.qty);
      }
    }
  });
}

export async function withItems(orders) {
  if (!orders.length) return [];
  const items = await db('order_items').whereIn('order_id', orders.map((o) => o.id)).orderBy('id');
  return orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) }));
}
