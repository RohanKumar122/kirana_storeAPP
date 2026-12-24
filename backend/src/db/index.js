import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import knex from 'knex';
import pg from 'pg';
import { config } from '../config.js';

// PostgreSQL returns BIGINT and NUMERIC as strings; all our values are safe integers.
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);

const here = path.dirname(fileURLToPath(import.meta.url));

function create() {
  if (config.databaseUrl) {
    return knex({ client: 'pg', connection: config.databaseUrl, pool: { min: 2, max: 20 } });
  }
  fs.mkdirSync(path.dirname(config.sqliteFile), { recursive: true });
  return knex({
    client: 'better-sqlite3',
    connection: { filename: config.sqliteFile },
    useNullAsDefault: true,
    pool: {
      // One connection: SQLite allows a single writer. Inside a transaction always query through trx.
      min: 1,
      max: 1,
      afterCreate(conn, done) {
        conn.pragma('journal_mode = WAL');
        conn.pragma('foreign_keys = ON');
        conn.pragma('busy_timeout = 5000');
        done(null, conn);
      },
    },
  });
}

export const db = create();

export async function migrate() {
  await db.migrate.latest({ directory: path.join(here, 'migrations'), loadExtensions: ['.js'] });
}

export async function insert(trx, table, row) {
  const [res] = await trx(table).insert(row).returning('id');
  return typeof res === 'object' ? res.id : res;
}
