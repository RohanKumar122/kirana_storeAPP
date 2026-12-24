// The cart lives on the customer's phone and holds items from one shop at a time.
import { useSyncExternalStore } from 'react';
import { randomId } from './format.js';

const KEY = 'kc_cart';
const EMPTY = { shop: null, items: {}, ref: '' };

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || EMPTY; } catch { return EMPTY; }
}

let cart = read();
const listeners = new Set();

function save(next) {
  cart = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  listeners.forEach((l) => l());
}

const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useCart = () => useSyncExternalStore(subscribe, () => cart);
export const clearCart = () => save(EMPTY);

export function setQty(shop, product, qty) {
  if (cart.shop && cart.shop.id !== shop.id && Object.keys(cart.items).length) {
    if (!window.confirm(`Your cart has items from ${cart.shop.name}. Clear it and shop here?`)) return;
    cart = EMPTY;
  }
  const items = { ...cart.items };
  if (qty <= 0) delete items[product.id];
  else {
    const { id, name, unit_label, sold_by, price_paise, icon } = product;
    items[product.id] = { id, name, unit_label, sold_by, price_paise, icon, qty };
  }
  // A new reference for every change lets the server ignore accidental repeat submits.
  save({ shop: { id: shop.id, slug: shop.slug, name: shop.name }, items, ref: randomId() });
}
