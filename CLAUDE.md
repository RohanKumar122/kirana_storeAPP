# Kirana Connect: project guide
Read this before opening code. SaaS where customers order from local shops for pickup (or delivery).
Also see README.md (running) and docs/ROADMAP.md (next work).

## Stack
Node 22+ (ESM), Express 5, Knex (SQLite in dev, PostgreSQL in Docker), zod, React 19 + React Router +
Tailwind 4 built by Vite. No TypeScript. One process serves API and built UI.

## Commands (run from the project root)
`npm run dev` (API :4000 + Vite :5173) · `npm start` (setup, build, serve) · `npm test` ·
`npm run setup` · `npm run set-password`
One part only: `npm run dev -w backend`, `npm run dev -w frontend`, `npm test -w backend`.
Add a package to one part: `npm install <pkg> -w backend` (or `-w frontend`). Never install in the root.

## Map
npm workspaces. Root holds only shared things: package.json (runs both parts), .env, data/ (SQLite +
uploads), docs/, Docker files. The backend resolves .env, data/ and frontend/dist from the root.

    backend/                API server (Express). Own package.json.
      src/index.js          boot: config check, migrate, seed, listen
      src/app.js            middleware order, route mounting, serves frontend/dist
      src/config.js         all environment variables, root paths
      src/db/index.js       knex instance, insert() helper
      src/db/migrations/    schema. Never edit an applied file; add 002_*.js
      src/db/seed.js        plans, categories, common catalogue, demo shops. Only ADDS missing rows
                            (by name/slug) on every start; append to its lists, never reorder
      src/middleware/       security.js (helmet, rate limits, CSRF), errors.js
      src/services/auth.js  sessions, lockout, requireRole, audit
      src/services/orders.js placing orders, stock, status transitions
      src/services/common.js validators, FEATURES, image upload, time slots
      src/routes/           public.js, customer.js, seller.js, admin.js, staff.js (shop workers)
      scripts/              setup.js (creates root .env), set-password.js
      tests/api.test.js
    frontend/               React UI (Vite). Own package.json and vite.config.js.
      src/pages/Customer.jsx  src/pages/Admin.jsx  src/pages/Staff.jsx  src/pages/seller/* (Workers.jsx)
      src/components/       ui.jsx (Page, BottomNav, SearchBar, SortMenu, Segmented, Sheet, Skeleton…),
                            charts.jsx, Scanner.jsx, Poster.jsx. Design tokens + glass utilities in src/index.css
      src/lib/              api.js (fetch + useLoad), cart.js, format.js
      dist/                 build output (served by the backend in production)

## Theme (green + yellow, flat, light/dark)
Flat design: no gradients, no glass. Colours live only in frontend/src/index.css `@theme`: brand (green),
accent (yellow), and role tokens cta (buttons), header (yellow home header), deep (dark cards), highlight,
canvas, surface, surface-2, ink. Utilities: card, card-raised, card-deep, tile, btn, btn-soft, btn-outline (ADD). Use `bg-surface` for cards, not `bg-white` (white stays white in dark mode).
Dark mode: `<html data-theme>` set by public/theme.js before render (system setting by default, saved
choice in localStorage `kc_theme`), synced by src/lib/theme.js, switched by `<ThemeSwitch />`. The dark
block flips the colour scales (50<->950), so normal classes work in both modes; `dark:` is for exceptions.
Always-dark cards (card-deep, bg-ink) use fixed colours: text-white/75, text-highlight.

## Data model
plans → sellers (features JSON, product_limit, plan_expires_at) → shops (1:1)
categories (shop_type: kirana|vegetable|fruit|dairy|bakery) → products (GLOBAL catalogue; status
approved|pending|rejected; optional own emoji `icon`, API returns coalesce(p.icon, c.icon))
shop_products (shop + product: price, mrp, stock, availability)
customers → orders → order_items (price and name snapshot); favorite_shops (customer + shop pins)
sellers → staff (workers: phone login, status active|disabled)
sessions (hashed tokens), login_attempts, audit_logs

## API (all under /api)
- Public: GET /config, /shops, /shops/:slug, /shops/:slug/products, /shops/:slug/slots
- /customer: register, login, logout, me, password, orders, orders/:id/cancel, orders/:id/paid,
  favorites, favorites/:shopId (PUT pins, DELETE unpins)
- /seller: login, logout, me, password, shop, photo, categories, catalog, barcode/:code, products,
  products/:id, custom-products, orders, orders/:id/status, orders/:id/payment-received, insights,
  staff, staff/:id (workers; need('staff_access'))
- /staff: login, logout, me, orders, orders/:id/packed (worker sees items only: no prices, phones, codes)
- /admin: login, logout, me, analytics, sellers, sellers/:id, sellers/:id/reset-password, plans,
  plans/:id, catalog/pending, catalog/:id, audit
- Paginated lists (/shops, /shops/:slug/products, /seller/products) take `sort`: a key into a fixed
  map of columns (SHOP_SORTS, PRODUCT_SORTS, LISTING_SORTS). Small lists are searched/sorted in the UI.

## Rules to keep
1. Money is integer **paise**. Time is epoch **ms**. Days and slots use IST.
2. Weight products: quantity and stock in **grams**, price per **kg**.
3. Validate every input with zod (`z.strictObject` for bodies).
4. Seller queries filter by `req.shop.id`, customer queries by `req.user.id`. Never take the id from input.
5. The server computes prices, totals and fees. Stock changes only inside transactions.
6. Inside a transaction query through `trx`, never `db` (SQLite has one connection, so it would hang).
7. Never select password hashes, pickup codes (seller side) or exact stock (public) into responses.
8. Queries must run on both SQLite and PostgreSQL. Raw SQL only with `?` bindings.
9. New state-changing requests need the `X-Requested-With: kirana` header (lib/api.js adds it).
10. No external scripts, fonts or images in the UI: the CSP allows only this origin.
11. Keep the bottom tab navigation; no hamburger menu. Mobile width first.

## Security model
bcrypt cost 12 · random session token in HttpOnly SameSite=Strict cookie, only its SHA-256 stored ·
separate cookie per role · lockout after 5 failures (account + IP) · rate limits · CSRF header and
Origin check · CSP/HSTS via helmet · uploads checked by file signature, random names · superadmin
exists only in .env · temporary seller passwords must be changed · audit log.

## Features and plans
Keys in `FEATURES` (backend/src/services/common.js): delivery, upi_payment, barcode_scanner, custom_products,
insights, whatsapp, qr_poster, staff_access. Stored per seller. The server enforces all of them except
qr_poster, which only hides the UI. staff_access is off for sellers created before it existed.
Plan expiry is shown to seller and superadmin but does not block anything (deliberate in v1).
To add a feature: add the key, a label in frontend/src/lib/format.js, guard the route with `need('key')`.

## Alerts
lib/watch.js `useOrderWatcher` polls an order list (first load is a baseline) and lib/notify.js plays a
Web Audio chime + shows a notification through public/sw.js. Works while the app/tab is open; no push
server, so nothing arrives when the app is fully closed. Customer, seller and staff apps each run one watcher.

## Shop types
SHOP_TYPES in backend/src/services/common.js and frontend/src/lib/format.js must match; the customer
home tabs (TYPES in pages/Customer.jsx) list them too. A new type also needs categories in seed.js.

## Gotchas
- better-sqlite3 is pinned to 12.x: 13.x failed a clean `npm ci` by compiling from source.
- Vite proxy must keep `changeOrigin: false`, or the CSRF Origin check fails in dev.
- `.env` bcrypt hash is single-quoted so `$` is not expanded.
