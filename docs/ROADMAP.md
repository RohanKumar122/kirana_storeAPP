# Roadmap

## v1.1: before wide launch
1. Phone OTP for customer signup and password reset (SMS or WhatsApp provider).
2. Payment gateway with webhooks (for example Razorpay or Cashfree) so payments verify themselves.
3. Self-service password reset and 2-step login for superadmin and sellers.
4. Scheduled database and upload backups; error monitoring and uptime alerts.

## v1.2: WhatsApp and notifications
- WhatsApp Business Cloud API: template message to the shop on each new order, and to the customer
  when it is ready. Needs a verified business number and approved templates; messages are charged.
- Add `services/notify.js`, called after `placeOrder` and `setStatus`, backed by an outbox table so a
  failed send is retried and never blocks an order.
- Note: the automatic message comes from the platform's business number, showing the customer's name
  and phone. It cannot be sent from the customer's own number; the v1 tap-to-send button does that.
- Web push and an installable PWA for sellers.

## v2: delivery
Delivery staff accounts, delivery areas by pincode or distance, live status, delivery slots,
cash collection reconciliation.

## Growth ideas
Repeat last order · send a photo of a handwritten list · udhaar (credit) ledger · offers and coupons ·
favourite shops · full Hindi and regional language UI · voice search · CSV/Excel price upload ·
supplier reorder suggestions from low stock · ratings · several staff logins per shop.

## Scaling steps, in order
1. PostgreSQL (done in Docker). 2. Move uploads to object storage with a CDN.
3. Redis for rate limits, then run several app instances. 4. Server-sent events instead of polling.
5. Compute analytics in SQL or daily summary tables (v1 totals 30 days of orders in memory).
6. Trigram search index for products and shops.
