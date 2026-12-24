import { assertConfig, config } from './config.js';
import { db, migrate } from './db/index.js';
import { seed } from './db/seed.js';
import { createApp } from './app.js';
import { cleanup } from './services/auth.js';

assertConfig();
await migrate();
await seed();
// Superadmin sessions do not survive a restart, so a changed password takes effect at once.
await db('sessions').where({ role: 'superadmin' }).del();
await cleanup();
setInterval(() => cleanup().catch(console.error), 3600_000).unref();

const server = createApp().listen(config.port, () => console.log(`Kirana Connect on http://localhost:${config.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => db.destroy().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
