// Shop browsing: no login needed. Only public columns are ever selected.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { HttpError, parse } from '../middleware/errors.js';
import { SHOP_TYPES, id, likeTerm, makeSlots, searchProducts, text, toList } from '../services/common.js';
import { slotCounts } from '../services/orders.js';

export const publicRoutes = Router();

const SHOP_COLUMNS = [
  's.id', 's.name', 's.slug', 's.type', 's.tagline', 's.address', 's.area', 's.city', 's.pincode', 's.phone',
  's.whatsapp', 's.upi_id', 's.owner_photo', 's.shop_photo', 's.is_open', 's.open_time', 's.close_time',
  's.delivery_enabled', 's.delivery_fee_paise', 's.free_delivery_above_paise', 's.min_order_paise',
  's.slot_minutes', 's.orders_per_slot', 'u.name as owner_name', 'u.features',
];

// Sort options are fixed lists of columns, so user input never reaches the SQL.
const SHOP_SORTS = {
  open: [{ column: 's.is_open', order: 'desc' }, 's.name', 's.id'],
  name: ['s.name', 's.id'],
  newest: [{ column: 's.id', order: 'desc' }],
};
const PRODUCT_SORTS = {
  name: ['p.name', 'sp.id'],
  price_low: ['sp.price_paise', 'p.name', 'sp.id'],
  price_high: [{ column: 'sp.price_paise', order: 'desc' }, 'p.name', 'sp.id'],
};

export const shopQuery = () =>
  db('shops as s').join('sellers as u', 'u.id', 's.seller_id').where('u.status', 'active').select(SHOP_COLUMNS);

export function publicShop({ features, orders_per_slot, slot_minutes, ...shop }) {
  const has = toList(features);
  return {
    ...shop,
    is_open: !!shop.is_open,
    delivery_enabled: !!shop.delivery_enabled && has.includes('delivery'),
    upi_id: has.includes('upi_payment') ? shop.upi_id : null,
    whatsapp: has.includes('whatsapp') ? shop.whatsapp : null,
  };
}

publicRoutes.get('/config', (req, res) => res.json({ publicUrl: config.publicUrl }));

publicRoutes.get('/shops', async (req, res) => {
  const q = parse(
    z.object({
      q: text(60, 0).optional(), type: z.enum(SHOP_TYPES).optional(), page: id.default(1),
      sort: z.enum(Object.keys(SHOP_SORTS)).default('open'),
    }),
    req.query,
  );
  const query = shopQuery().orderBy(SHOP_SORTS[q.sort]);
  if (q.type) query.where('s.type', q.type);
  if (q.q) {
    const term = likeTerm(q.q);
    query.where((w) => {
      for (const col of ['s.name', 's.area', 's.city', 's.pincode']) w.orWhereRaw('lower(??) like ?', [col, term]);
    });
  }
  const rows = await query.limit(21).offset((q.page - 1) * 20);
  res.json({ shops: rows.slice(0, 20).map(publicShop), more: rows.length > 20 });
});

async function findShop(slug) {
  const shop = await shopQuery().where('s.slug', String(slug)).first();
  if (!shop) throw new HttpError(404, 'Shop not found');
  return shop;
}

publicRoutes.get('/shops/:slug', async (req, res) => {
  const shop = await findShop(req.params.slug);
  const categories = await db('shop_products as sp')
    .join('products as p', 'p.id', 'sp.product_id')
    .join('categories as c', 'c.id', 'p.category_id')
    .where({ 'sp.shop_id': shop.id, 'sp.is_available': true })
    .groupBy('c.id', 'c.name', 'c.name_hi', 'c.icon', 'c.sort')
    .select('c.id', 'c.name', 'c.name_hi', 'c.icon')
    .count({ items: '*' })
    .orderBy('c.sort');
  res.json({ shop: publicShop(shop), categories });
});

publicRoutes.get('/shops/:slug/products', async (req, res) => {
  const q = parse(z.object({
    category: id.optional(), q: text(60, 0).optional(), page: id.default(1),
    sort: z.enum(Object.keys(PRODUCT_SORTS)).default('name'),
  }), req.query);
  const shop = await findShop(req.params.slug);
  const query = db('shop_products as sp')
    .join('products as p', 'p.id', 'sp.product_id')
    .join('categories as c', 'c.id', 'p.category_id')
    .where({ 'sp.shop_id': shop.id, 'sp.is_available': true })
    .select(
      'sp.id', 'sp.price_paise', 'sp.mrp_paise', 'sp.stock_qty', 'sp.track_stock',
      'p.name', 'p.name_hi', 'p.brand', 'p.unit_label', 'p.sold_by', 'p.image', db.raw('coalesce(p.icon, c.icon) as icon'),
    )
    .orderBy(PRODUCT_SORTS[q.sort]);
  if (q.category) query.where('p.category_id', q.category);
  searchProducts(query, q.q);
  const rows = await query.limit(41).offset((q.page - 1) * 40);
  res.json({
    products: rows.slice(0, 40).map(({ stock_qty, track_stock, ...p }) => ({
      ...p,
      in_stock: !track_stock || stock_qty >= (p.sold_by === 'weight' ? 250 : 1),
      // Exact stock is the seller's private information; only warn when it is nearly gone.
      left: track_stock && p.sold_by === 'unit' && stock_qty <= 5 ? stock_qty : null,
    })),
    more: rows.length > 40,
  });
});

publicRoutes.get('/shops/:slug/slots', async (req, res) => {
  const shop = await findShop(req.params.slug);
  const slots = makeSlots(shop);
  const counts = await slotCounts(shop.id, slots);
  res.json({ slots: slots.filter((s) => (counts.get(s) || 0) < shop.orders_per_slot) });
});
