# Kirana Connect (v1)

Order from your neighbourhood kirana, vegetable or fruit shop, then pick it up without queueing.
Shops can also switch on home delivery.

## Project layout
    backend/    API server (Express, Knex). Code in backend/src, tests in backend/tests
    frontend/   React UI (Vite, Tailwind). Code in frontend/src
    data/       SQLite database and uploaded photos (created on first run)
    .env        settings for both (created on first run)

Run every command from the project root. To work on one part: `npm run dev -w frontend`,
`npm test -w backend`. To add a package: `npm install <name> -w backend` (or `-w frontend`).

## Run it
Needs Node.js 22 or newer.

    npm install
    npm start          # http://localhost:4000

The first start creates `.env` and **prints the superadmin and demo passwords once. Save them.**
For development with live reload: `npm run dev` and open http://localhost:5173.

| Portal | Address | Sign in with |
|---|---|---|
| Customer | `/` | 9000000001 (demo) or register |
| Seller | `/seller` | ramesh@demo.local (Pro), sunita@demo.local (Growth), salim@demo.local, meena@demo.local (Starter) |
| Superadmin | `/admin` | `SUPERADMIN_EMAIL` in `.env` |

All demo accounts share `DEMO_PASSWORD` from `.env`. Change the superadmin password with `npm run set-password`.

## Try an order (2 minutes)
1. Customer: open Gupta Kirana Store, add items, choose a pickup time, place the order. Note the 4 digit code.
2. Seller (ramesh): Orders, Accept, Mark ready, type the customer's code, Hand over.
3. Superadmin: see the order in Analytics.

Use a private window or a second browser to keep the roles side by side.

## What is included
- **Superadmin:** create, suspend and reset sellers; switch features per seller; plans and renewals;
  usage analytics with upgrade suggestions; approve new products; activity log.
- **Seller:** bulk add from a common product list (only price and stock), barcode scan (camera, USB
  scanner or typing), new products with photo, stock and availability, low stock filter, order handling,
  open/closed switch, pickup slot capacity, delivery settings, UPI ID, owner and shop photos, sales
  insights, printable QR poster.
- **Customer:** shop search by name, area or pincode; categories with Hindi names; cart; pickup slots;
  cash or UPI; order status and pickup code; WhatsApp and call buttons.

## Using a phone on your Wi-Fi
Set `PUBLIC_URL=http://<your-computer-ip>:4000` in `.env`, restart, and open that address.
The camera scanner only works on **HTTPS or localhost**; typing the barcode works everywhere.
Print QR posters only after `PUBLIC_URL` is your real domain, because the address is inside the code.

## Docker (deployment)
    npm run setup                 # once, creates .env
    docker compose up -d --build  # app + PostgreSQL on port 4000

**From a phone (testing):** set `PUBLIC_URL=http://<server-ip>:4000` in `.env`, allow TCP 4000 in the
server/cloud firewall, then open that address. Over plain http the barcode camera and phone
notifications are blocked by the browser, and data is not encrypted, so use HTTPS for real customers.

With a domain and automatic HTTPS, set in `.env`: `DOMAIN=shop.example.com`,
`PUBLIC_URL=https://shop.example.com`, `TRUST_PROXY=1`, `APP_BIND=127.0.0.1`, then
`docker compose --profile https up -d --build`.

Demo data is off in Docker (`DOCKER_SEED_DEMO=true` turns it on). The Docker files have not been
build-tested yet.

**Backup:** `docker compose exec db pg_dump -U kirana kirana > backup.sql`, and copy the `uploads` volume.

## Vercel (deployment)
`vercel.json` builds the UI to `frontend/dist` (served from Vercel's CDN) and sends `/api`, `/uploads`
and `/healthz` to one serverless function, `api/index.js`, which runs the same Express app.

1. Create a PostgreSQL database (Neon, Supabase, Vercel Postgres…). SQLite does not work on Vercel:
   functions have no lasting disk.
2. Import the GitHub repo in Vercel and set these environment variables:
   `DATABASE_URL`, `PUBLIC_URL` (your https address), `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD_HASH`
   (from `npm run setup` or `npm run set-password`; paste without the single quotes), `TRUST_PROXY=1`,
   `SEED_DEMO=false` (or `true` plus `DEMO_PASSWORD` for a demo), `UPLOAD_DIR=/tmp/uploads`.
3. Deploy. Tables are created on the first request.

Limits on Vercel: uploaded photos live in `/tmp` and disappear when the function restarts (use Docker,
or add object storage, for real photos); rate limits are counted per function instance.

## Before real customers
- [ ] Real domain with HTTPS; `TRUST_PROXY` matches your proxy
- [ ] New superadmin password; `SEED_DEMO=false`; fresh database (no demo accounts)
- [ ] `.env` kept private and never committed
- [ ] Daily backups, and one restore tried
- [ ] Phone OTP for customers (see roadmap)
- [ ] Privacy policy and terms; independent security review

## Known limits of v1
- UPI is a direct payment to the shop. The app cannot verify it; the shopkeeper checks and confirms.
- WhatsApp is a tap-to-send message, not an automatic notification.
- Customer phone numbers are not verified, and there is no "forgot password" for customers.
- One shop per seller. Order updates refresh every 15-20 seconds.
- Rate limits are held in memory, so they are per server instance.

## Tests
    npm test
    TEST_DATABASE_URL=postgres://user:pass@host/empty_db npm test
