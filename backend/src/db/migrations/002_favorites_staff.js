// Favourite (pinned) shops for customers, and shop workers who can see and pack orders.
export async function up(db) {
  await db.schema.createTable('favorite_shops', (t) => {
    t.integer('customer_id').notNullable().references('customers.id').onDelete('CASCADE');
    t.integer('shop_id').notNullable().references('shops.id').onDelete('CASCADE');
    t.bigInteger('created_at').notNullable();
    t.primary(['customer_id', 'shop_id']);
  });

  // Workers belong to one seller. They sign in with phone + password set by the seller.
  await db.schema.createTable('staff', (t) => {
    t.increments('id');
    t.integer('seller_id').notNullable().references('sellers.id').onDelete('CASCADE');
    t.string('name', 80).notNullable();
    t.string('phone', 15).notNullable().unique();
    t.string('password_hash', 80).notNullable();
    t.string('status', 10).notNullable().defaultTo('active');
    t.bigInteger('created_at').notNullable();
    t.index(['seller_id']);
  });
}

export async function down(db) {
  await db.schema.dropTableIfExists('staff');
  await db.schema.dropTableIfExists('favorite_shops');
}
