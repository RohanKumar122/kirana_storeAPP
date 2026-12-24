// Money is stored in paise, timestamps in epoch milliseconds (portable across SQLite and PostgreSQL).
export async function up(db) {
  const time = (t, name = 'created_at') => t.bigInteger(name).notNullable();

  await db.schema.createTable('plans', (t) => {
    t.increments('id');
    t.string('name', 60).notNullable().unique();
    t.integer('price_paise').notNullable();
    t.integer('product_limit').notNullable();
    t.integer('monthly_order_limit').notNullable(); // used to suggest a plan, not enforced
    t.text('features').notNullable();
  });

  await db.schema.createTable('sellers', (t) => {
    t.increments('id');
    t.string('name', 80).notNullable();
    t.string('email', 160).notNullable().unique();
    t.string('phone', 15).notNullable().unique();
    t.string('password_hash', 80).notNullable();
    t.string('status', 12).notNullable().defaultTo('active');
    t.boolean('must_change_password').notNullable().defaultTo(true);
    t.integer('plan_id').references('plans.id');
    t.bigInteger('plan_expires_at');
    t.integer('product_limit').notNullable().defaultTo(200);
    t.text('features').notNullable();
    time(t);
  });

  await db.schema.createTable('shops', (t) => {
    t.increments('id');
    t.integer('seller_id').notNullable().references('sellers.id').unique(); // v1: one shop per seller
    t.string('name', 100).notNullable();
    t.string('slug', 80).notNullable().unique();
    t.string('type', 12).notNullable().defaultTo('kirana');
    t.string('tagline', 140);
    t.string('address', 250).notNullable().defaultTo('');
    t.string('area', 80).notNullable().defaultTo('');
    t.string('city', 80).notNullable().defaultTo('');
    t.string('pincode', 6).notNullable().defaultTo('');
    t.string('phone', 15).notNullable();
    t.string('whatsapp', 15);
    t.string('upi_id', 80);
    t.string('owner_photo', 120);
    t.string('shop_photo', 120);
    t.boolean('is_open').notNullable().defaultTo(true);
    t.string('open_time', 5).notNullable().defaultTo('08:00');
    t.string('close_time', 5).notNullable().defaultTo('21:00');
    t.integer('slot_minutes').notNullable().defaultTo(30);
    t.integer('orders_per_slot').notNullable().defaultTo(5);
    t.boolean('delivery_enabled').notNullable().defaultTo(false);
    t.integer('delivery_fee_paise').notNullable().defaultTo(0);
    t.integer('free_delivery_above_paise').notNullable().defaultTo(0);
    t.integer('min_order_paise').notNullable().defaultTo(0);
    time(t);
    t.index(['city', 'type']);
    t.index(['pincode']);
  });

  await db.schema.createTable('categories', (t) => {
    t.increments('id');
    t.string('name', 60).notNullable().unique();
    t.string('name_hi', 60);
    t.string('shop_type', 12).notNullable();
    t.string('icon', 8).notNullable();
    t.integer('sort').notNullable().defaultTo(0);
  });

  // The global catalogue shared by every shop.
  await db.schema.createTable('products', (t) => {
    t.increments('id');
    t.integer('category_id').notNullable().references('categories.id');
    t.string('name', 100).notNullable();
    t.string('name_hi', 100);
    t.string('brand', 60).notNullable().defaultTo('');
    t.string('unit_label', 30).notNullable();
    t.string('sold_by', 6).notNullable().defaultTo('unit'); // unit | weight (qty in grams, price per kg)
    t.string('barcode', 14);
    t.string('image', 120);
    t.integer('mrp_paise').notNullable().defaultTo(0);
    t.string('status', 10).notNullable().defaultTo('approved'); // approved | pending | rejected
    t.integer('created_by_shop_id').references('shops.id');
    time(t);
    t.index(['barcode']);
    t.index(['category_id', 'status']);
  });

  // What one shop sells from the catalogue, with its own price and stock.
  await db.schema.createTable('shop_products', (t) => {
    t.increments('id');
    t.integer('shop_id').notNullable().references('shops.id');
    t.integer('product_id').notNullable().references('products.id');
    t.integer('price_paise').notNullable();
    t.integer('mrp_paise').notNullable().defaultTo(0);
    t.integer('stock_qty').notNullable().defaultTo(0);
    t.boolean('track_stock').notNullable().defaultTo(true);
    t.integer('low_stock_at').notNullable().defaultTo(5);
    t.boolean('is_available').notNullable().defaultTo(true);
    time(t, 'updated_at');
    t.unique(['shop_id', 'product_id']);
  });

  await db.schema.createTable('customers', (t) => {
    t.increments('id');
    t.string('name', 80).notNullable();
    t.string('phone', 15).notNullable().unique();
    t.string('password_hash', 80).notNullable();
    t.string('address', 250).notNullable().defaultTo('');
    time(t);
  });

  await db.schema.createTable('sessions', (t) => {
    t.string('token_hash', 64).primary();
    t.string('role', 10).notNullable();
    t.integer('user_id').notNullable();
    time(t, 'expires_at');
    t.index(['role', 'user_id']);
  });

  await db.schema.createTable('login_attempts', (t) => {
    t.string('key', 64).primary();
    t.integer('fails').notNullable();
    time(t, 'locked_until');
    time(t, 'updated_at');
  });

  await db.schema.createTable('orders', (t) => {
    t.increments('id');
    t.string('code', 14).notNullable().unique();
    t.integer('shop_id').notNullable().references('shops.id');
    t.integer('customer_id').notNullable().references('customers.id');
    t.string('client_ref', 40).notNullable(); // stops duplicate orders on double tap / retry
    t.string('fulfilment', 8).notNullable();
    t.string('status', 16).notNullable();
    t.string('payment_method', 6).notNullable();
    t.string('payment_status', 8).notNullable();
    t.string('upi_ref', 40);
    t.string('pickup_code', 4).notNullable();
    t.bigInteger('slot_start');
    t.string('address', 250);
    t.string('note', 200);
    t.integer('subtotal_paise').notNullable();
    t.integer('delivery_fee_paise').notNullable();
    t.integer('total_paise').notNullable();
    time(t);
    time(t, 'updated_at');
    t.unique(['customer_id', 'client_ref']);
    t.index(['shop_id', 'status', 'created_at']);
    t.index(['shop_id', 'slot_start']);
    t.index(['created_at']);
  });

  await db.schema.createTable('order_items', (t) => {
    t.increments('id');
    t.integer('order_id').notNullable().references('orders.id').onDelete('CASCADE');
    t.integer('shop_product_id').notNullable(); // no FK: order history survives product removal
    t.string('name', 120).notNullable();
    t.string('unit_label', 30).notNullable();
    t.string('sold_by', 6).notNullable();
    t.integer('qty').notNullable();
    t.integer('price_paise').notNullable();
    t.integer('line_total_paise').notNullable();
    t.index(['order_id']);
  });

  await db.schema.createTable('audit_logs', (t) => {
    t.increments('id');
    t.string('actor_role', 10).notNullable();
    t.integer('actor_id');
    t.string('action', 60).notNullable();
    t.string('detail', 250);
    t.string('ip', 45);
    time(t);
    t.index(['created_at']);
  });
}

export async function down(db) {
  for (const name of [
    'audit_logs', 'order_items', 'orders', 'login_attempts', 'sessions', 'customers',
    'shop_products', 'products', 'categories', 'shops', 'sellers', 'plans',
  ]) await db.schema.dropTableIfExists(name);
}
