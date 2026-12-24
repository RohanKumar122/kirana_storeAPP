// Products get their own emoji (falls back to the category icon when empty).
export async function up(knex) {
  await knex.schema.alterTable('products', (t) => {
    t.string('icon', 16);
  });
}

export async function down(knex) {
  await knex.schema.alterTable('products', (t) => {
    t.dropColumn('icon');
  });
}
