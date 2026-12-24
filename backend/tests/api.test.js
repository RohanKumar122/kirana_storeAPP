// End to end API tests, mostly security behaviour. Run: npm test
// Uses a temporary SQLite file, or an EMPTY PostgreSQL database when TEST_DATABASE_URL is set.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kirana-'));
Object.assign(process.env, {
  SUPERADMIN_EMAIL: 'boss@test.local',
  SUPERADMIN_PASSWORD_HASH: bcrypt.hashSync('super-secret-pass', 4),
  DATABASE_URL: process.env.TEST_DATABASE_URL || '',
  SQLITE_FILE: path.join(tmp, 'test.db'),
  UPLOAD_DIR: path.join(tmp, 'uploads'),
  SEED_DEMO: 'true',
  DEMO_PASSWORD: 'demo-password-1',
  BARCODE_LOOKUP: 'false',
  PUBLIC_URL: 'http://localhost:4000',
  RATE_LIMIT_AUTH: '1000',
});

const { db, migrate } = await import('../src/db/index.js');
const { seed } = await import('../src/db/seed.js');
const { createApp } = await import('../src/app.js');

let server;
let base;
before(async () => {
  await migrate();
  await seed();
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await db.destroy();
  fs.rmSync(tmp, { recursive: true, force: true });
});

function client() {
  const jar = new Map();
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'kirana',
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
  };
  return call;
}

async function sellerClient(mail) {
  const c = client();
  assert.equal((await c('POST', '/api/seller/login', { email: mail, password: 'demo-password-1' })).status, 200);
  return c;
}
async function buyerClient(phone = '9000000001') {
  const c = client();
  const r = await c('POST', '/api/customer/login', { phone, password: 'demo-password-1' });
  assert.equal(r.status, 200);
  return c;
}
async function orderInput(extra = {}) {
  const c = client();
  const { shop } = (await c('GET', '/api/shops/gupta-kirana')).body;
  const { products } = (await c('GET', '/api/shops/gupta-kirana/products')).body;
  const { slots } = (await c('GET', '/api/shops/gupta-kirana/slots')).body;
  const item = products.find((p) => p.sold_by === 'unit' && p.in_stock && !p.left);
  return {
    shop_id: shop.id, client_ref: crypto.randomUUID(), fulfilment: 'pickup', payment_method: 'cash',
    slot_start: slots.at(-1), items: [{ shop_product_id: item.id, qty: 2 }], ...extra,
  };
}

test('security headers, public data and no leaked secrets', async () => {
  const r = await client()('GET', '/api/shops');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.ok(r.body.shops.length >= 4);
  assert.doesNotMatch(JSON.stringify(r.body), /password|seller_id|features/);
});

test('lists sort by a fixed set of options; unknown sorts are rejected', async () => {
  const c = client();
  const prices = async (sort) => (await c('GET', `/api/shops/gupta-kirana/products?sort=${sort}`)).body.products.map((p) => p.price_paise);
  const low = await prices('price_low');
  assert.deepEqual(low, [...low].sort((a, b) => a - b));
  const high = await prices('price_high');
  assert.deepEqual(high, [...high].sort((a, b) => b - a));
  const names = (await c('GET', '/api/shops?sort=name')).body.shops.map((s) => s.name);
  assert.deepEqual(names, [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  assert.equal((await c('GET', '/api/shops?sort=s.name;drop')).status, 400);
  const seller = await sellerClient('ramesh@demo.local');
  const stock = (await seller('GET', '/api/seller/products?sort=stock_low')).body.products.filter((p) => p.track_stock).map((p) => p.stock_qty);
  assert.deepEqual(stock, [...stock].sort((a, b) => a - b));
  assert.equal((await seller('GET', '/api/seller/products?sort=evil')).status, 400);
});

test('protected routes need a session, and one role cannot use another', async () => {
  const c = client();
  for (const url of ['/api/admin/analytics', '/api/seller/products', '/api/customer/orders']) {
    assert.equal((await c('GET', url)).status, 401, url);
  }
  const seller = await sellerClient('ramesh@demo.local');
  assert.equal((await seller('GET', '/api/admin/analytics')).status, 401);
});

test('CSRF: missing header or foreign origin is blocked', async () => {
  const c = client();
  const body = { phone: '9000000001', password: 'demo-password-1' };
  assert.equal((await c('POST', '/api/customer/login', body, { 'x-requested-with': '' })).status, 403);
  assert.equal((await c('POST', '/api/customer/login', body, { origin: 'https://evil.example' })).status, 403);
});

test('session cookie is HttpOnly and SameSite=Strict', async () => {
  const r = await client()('POST', '/api/customer/login', { phone: '9000000001', password: 'demo-password-1' });
  const cookie = r.headers.getSetCookie()[0];
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
});

test('account locks after 5 wrong passwords', async () => {
  const c = client();
  const bad = { email: 'meena@demo.local', password: 'wrong-wrong' };
  for (let i = 0; i < 5; i++) assert.equal((await c('POST', '/api/seller/login', bad)).status, 401);
  assert.equal((await c('POST', '/api/seller/login', { ...bad, password: 'demo-password-1' })).status, 429);
});

test('injection text is treated as plain data', async () => {
  const r = await client()('GET', `/api/shops?q=${encodeURIComponent("' OR 1=1; DROP TABLE shops;--")}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.shops.length, 0);
  assert.ok((await client()('GET', '/api/shops')).body.shops.length);
});

test('price and totals come from the server; extra fields are rejected', async () => {
  const buyer = await buyerClient();
  const input = await orderInput();
  assert.equal((await buyer('POST', '/api/customer/orders', { ...input, total_paise: 1 })).status, 400);
  const bad = { ...input, items: [{ ...input.items[0], price_paise: 1 }] };
  assert.equal((await buyer('POST', '/api/customer/orders', bad)).status, 400);
});

test('full pickup flow: idempotent, stock moves, pickup code required, tenants isolated', async () => {
  const buyer = await buyerClient();
  const input = await orderInput();
  const spId = input.items[0].shop_product_id;
  const before_ = (await db('shop_products').where({ id: spId }).first()).stock_qty;

  const first = await buyer('POST', '/api/customer/orders', input);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  const second = await buyer('POST', '/api/customer/orders', input);
  assert.equal(second.body.id, first.body.id, 'retry must not create a second order');
  assert.equal((await db('shop_products').where({ id: spId }).first()).stock_qty, before_ - 2);

  const mine = (await buyer('GET', '/api/customer/orders')).body.orders[0];
  const owner = await sellerClient('ramesh@demo.local');
  const other = await sellerClient('sunita@demo.local');

  const url = `/api/seller/orders/${first.body.id}/status`;
  assert.equal((await other('POST', url, { status: 'accepted' })).status, 404);
  assert.equal((await other('PATCH', `/api/seller/products/${spId}`, { price_paise: 100 })).status, 404);
  assert.equal((await other('DELETE', `/api/seller/products/${spId}`)).status, 404);

  const seen = (await owner('GET', '/api/seller/orders')).body.orders.find((o) => o.id === first.body.id);
  assert.equal(seen.pickup_code, undefined);
  assert.equal((await owner('POST', url, { status: 'completed' })).status, 409);
  assert.equal((await owner('POST', url, { status: 'accepted' })).status, 200);
  assert.equal((await buyer('POST', `/api/customer/orders/${first.body.id}/cancel`)).status, 409);
  assert.equal((await owner('POST', url, { status: 'ready' })).status, 200);
  const wrong = mine.pickup_code === '0000' ? '1111' : '0000';
  assert.equal((await owner('POST', url, { status: 'completed', pickup_code: wrong })).status, 400);
  assert.equal((await owner('POST', url, { status: 'completed', pickup_code: mine.pickup_code })).status, 200);
});

test('cancelling returns stock; overselling is refused', async () => {
  const buyer = await buyerClient();
  const input = await orderInput();
  const spId = input.items[0].shop_product_id;
  const stock = async () => (await db('shop_products').where({ id: spId }).first()).stock_qty;
  const start = await stock();
  const r = await buyer('POST', '/api/customer/orders', input);
  assert.equal((await buyer('POST', `/api/customer/orders/${r.body.id}/cancel`)).status, 200);
  assert.equal(await stock(), start);

  await db('shop_products').where({ id: spId }).update({ stock_qty: 1 });
  const over = await buyer('POST', '/api/customer/orders', await orderInput({ items: input.items }));
  assert.equal(over.status, 409);
  assert.equal(await stock(), 1);
});

test('pickup slot capacity is enforced', async () => {
  const buyer = await buyerClient();
  const input = await orderInput();
  await db('shops').where({ id: input.shop_id }).update({ orders_per_slot: 1 });
  const slot = (await client()('GET', '/api/shops/gupta-kirana/slots')).body.slots[0];
  const a = await buyer('POST', '/api/customer/orders', { ...input, client_ref: crypto.randomUUID(), slot_start: slot, items: await otherItem() });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  const b = await buyer('POST', '/api/customer/orders', { ...input, client_ref: crypto.randomUUID(), slot_start: slot, items: await otherItem() });
  assert.equal(b.status, 409);
});

async function otherItem() {
  const { products } = (await client()('GET', '/api/shops/gupta-kirana/products')).body;
  const p = products.find((x) => x.sold_by === 'weight');
  return [{ shop_product_id: p.id, qty: 500 }];
}

test('superadmin creates a seller, who must change the password; features are enforced', async () => {
  const admin = client();
  assert.equal((await admin('POST', '/api/admin/login', { email: 'boss@test.local', password: 'super-secret-pass' })).status, 200);
  const plans = (await admin('GET', '/api/admin/plans')).body.plans;
  const made = await admin('POST', '/api/admin/sellers', {
    name: 'New Seller', email: 'new@test.local', phone: '9111111111', shop_name: 'New Shop', type: 'kirana', plan_id: plans[0].id,
  });
  assert.equal(made.status, 201, JSON.stringify(made.body));

  const s = client();
  await s('POST', '/api/seller/login', { email: 'new@test.local', password: made.body.password });
  assert.equal((await s('GET', '/api/seller/products')).status, 403);
  assert.equal((await s('POST', '/api/seller/password', { current: made.body.password, next: 'my-own-password' })).status, 200);
  assert.equal((await s('GET', '/api/seller/products')).status, 200);
  assert.equal((await s('PATCH', '/api/seller/shop', { delivery_enabled: true })).status, 403);
  assert.equal((await s('GET', '/api/seller/insights')).status, 403);
  assert.equal((await s('PATCH', '/api/seller/shop', { seller_id: 1 })).status, 400);

  // custom product stays private until approved
  const cat = (await s('GET', '/api/seller/categories')).body.categories[0];
  const custom = { category_id: cat.id, name: 'Special Sattu', unit_label: '500 g', sold_by: 'unit', barcode: '8901234567894', price_paise: 8000 };
  assert.equal((await s('POST', '/api/seller/custom-products', custom)).status, 201);
  const other = await sellerClient('sunita@demo.local');
  assert.equal((await other('GET', '/api/seller/barcode/8901234567894')).body.product, null);
  const pending = (await admin('GET', '/api/admin/catalog/pending')).body.products;
  assert.equal((await admin('POST', `/api/admin/catalog/${pending[0].id}`, { status: 'approved' })).status, 200);
  assert.equal((await other('GET', '/api/seller/barcode/8901234567894')).body.product.name, 'Special Sattu');

  // suspension ends the session and hides the shop
  const sellers = (await admin('GET', '/api/admin/sellers')).body.sellers;
  const target = sellers.find((x) => x.email === 'new@test.local');
  await admin('PATCH', `/api/admin/sellers/${target.id}`, { status: 'suspended' });
  assert.equal((await s('GET', '/api/seller/me')).status, 401);
  assert.equal((await client()('GET', `/api/shops/${target.slug}`)).status, 404);
  assert.equal((await admin('GET', '/api/admin/analytics')).status, 200);
});

test('uploads must be real images', async () => {
  const s = await sellerClient('ramesh@demo.local');
  const fake = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  assert.equal((await s('POST', '/api/seller/photo', { kind: 'owner', data: fake })).status, 400);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVoAAAAABJRU5ErkJggg==';
  assert.equal((await s('POST', '/api/seller/photo', { kind: 'owner', data: png })).status, 200);
});

test('customers pin favourite shops; pins are private to each customer', async () => {
  const buyer = await buyerClient();
  const shops = (await client()('GET', '/api/shops')).body.shops;
  assert.equal((await client()('GET', '/api/customer/favorites')).status, 401);
  assert.equal((await buyer('PUT', `/api/customer/favorites/${shops[1].id}`)).status, 200);
  assert.equal((await buyer('PUT', `/api/customer/favorites/${shops[1].id}`)).status, 200, 'pinning twice is harmless');
  assert.equal((await buyer('PUT', `/api/customer/favorites/${shops[2].id}`)).status, 200);
  assert.equal((await buyer('PUT', '/api/customer/favorites/999999')).status, 404);
  const pinned = (await buyer('GET', '/api/customer/favorites')).body.shops;
  assert.deepEqual(pinned.map((s) => s.id).sort(), [shops[1].id, shops[2].id].sort());
  assert.doesNotMatch(JSON.stringify(pinned), /password|seller_id|features/);

  const otherBuyer = client();
  assert.equal((await otherBuyer('POST', '/api/customer/register', { name: 'Pin Tester', phone: '9000000077', password: 'pin-tester-1' })).status, 201);
  assert.equal((await otherBuyer('GET', '/api/customer/favorites')).body.shops.length, 0);
  assert.equal((await otherBuyer('DELETE', `/api/customer/favorites/${shops[1].id}`)).status, 200);
  assert.equal((await buyer('GET', '/api/customer/favorites')).body.shops.length, 2, "another customer cannot remove my pins");

  assert.equal((await buyer('DELETE', `/api/customer/favorites/${shops[1].id}`)).status, 200);
  assert.deepEqual((await buyer('GET', '/api/customer/favorites')).body.shops.map((s) => s.id), [shops[2].id]);
});

test('workers: superadmin gates access, workers only see and pack their own shop orders', async () => {
  const owner = await sellerClient('ramesh@demo.local');
  const growth = await sellerClient('sunita@demo.local');
  assert.equal((await growth('GET', '/api/seller/staff')).status, 403, 'not in plan');

  const worker = { name: 'Raju Packer', phone: '9222222222', password: 'packer-pass-1' };
  assert.equal((await owner('POST', '/api/seller/staff', { ...worker, seller_id: 5 })).status, 400);
  assert.equal((await owner('POST', '/api/seller/staff', worker)).status, 201);
  assert.equal((await owner('POST', '/api/seller/staff', worker)).status, 409, 'phone must be unique');
  const list = (await owner('GET', '/api/seller/staff')).body.staff;
  assert.equal(list.length, 1);
  assert.equal(list[0].password_hash, undefined);
  assert.equal((await growth('PATCH', `/api/seller/staff/${list[0].id}`, { status: 'disabled' })).status, 403);

  const w = client();
  assert.equal((await w('POST', '/api/staff/login', { phone: worker.phone, password: 'wrong-password' })).status, 401);
  assert.equal((await w('POST', '/api/staff/login', { phone: worker.phone, password: worker.password })).status, 200);
  assert.equal((await w('GET', '/api/seller/orders')).status, 401, 'a worker is not a seller');
  assert.equal((await w('GET', '/api/staff/me')).body.shop.name, 'Gupta Kirana Store');

  // An order for this shop, accepted by the owner, is packed by the worker.
  const buyer = await buyerClient();
  const placed = await buyer('POST', '/api/customer/orders', await orderInput());
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const orderId = placed.body.id;
  const visible = (await w('GET', '/api/staff/orders')).body.orders.find((o) => o.id === orderId);
  assert.ok(visible);
  assert.doesNotMatch(JSON.stringify(visible), /phone|pickup_code|address|total_paise|upi/);
  assert.equal((await w('POST', `/api/staff/orders/${orderId}/packed`)).status, 409, 'must be accepted first');
  assert.equal((await owner('POST', `/api/seller/orders/${orderId}/status`, { status: 'accepted' })).status, 200);
  assert.equal((await w('POST', `/api/staff/orders/${orderId}/packed`)).status, 200);
  assert.equal((await db('orders').where({ id: orderId }).first()).status, 'ready');

  // Another shop's order is invisible to this worker.
  const otherShop = await db('shops').whereNot({ name: 'Gupta Kirana Store' }).first();
  const foreign = await db('orders').where({ shop_id: otherShop.id }).first();
  if (foreign) assert.equal((await w('POST', `/api/staff/orders/${foreign.id}/packed`)).status, 404);

  // Superadmin switching the feature off blocks the worker at once.
  const admin = client();
  await admin('POST', '/api/admin/login', { email: 'boss@test.local', password: 'super-secret-pass' });
  const seller = (await admin('GET', '/api/admin/sellers')).body.sellers.find((s) => s.email === 'ramesh@demo.local');
  const without = seller.features.filter((f) => f !== 'staff_access');
  assert.equal((await admin('PATCH', `/api/admin/sellers/${seller.id}`, { features: without })).status, 200);
  assert.equal((await w('GET', '/api/staff/orders')).status, 403);
  assert.equal((await owner('GET', '/api/seller/staff')).status, 403);
  await admin('PATCH', `/api/admin/sellers/${seller.id}`, { features: seller.features });
  assert.equal((await w('GET', '/api/staff/orders')).status, 200);

  // The owner disabling the worker ends the worker's session.
  assert.equal((await owner('PATCH', `/api/seller/staff/${list[0].id}`, { status: 'disabled' })).status, 200);
  assert.equal((await w('GET', '/api/staff/orders')).status, 401);
  assert.equal((await w('POST', '/api/staff/login', { phone: worker.phone, password: worker.password })).status, 403);
});

test('seeding again adds nothing twice; every shop type has categories and shops', async () => {
  const count = async (table) => Number((await db(table).count({ n: '*' }).first()).n);
  const before = { categories: await count('categories'), products: await count('products'), shops: await count('shops'), listings: await count('shop_products') };
  await seed();
  assert.deepEqual({ categories: await count('categories'), products: await count('products'), shops: await count('shops'), listings: await count('shop_products') }, before);
  for (const type of ['kirana', 'vegetable', 'fruit', 'dairy', 'bakery']) {
    const r = await client()('GET', `/api/shops?type=${type}`);
    assert.ok(r.body.shops.length >= 1, `a ${type} shop exists`);
    const shop = await client()('GET', `/api/shops/${r.body.shops[0].slug}`);
    assert.ok(shop.body.categories.length >= 3, `${type} shop has categories`);
  }
  const products = await client()('GET', '/api/shops/fresh-fruit-house/products?q=banana');
  assert.equal(products.body.products[0].icon, '🍌', 'products carry their own emoji');
});
