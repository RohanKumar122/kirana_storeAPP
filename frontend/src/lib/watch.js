// Polls an order list and reports what changed since the last look (new orders, status changes).
// The first load is only a baseline, so opening the app never plays old alerts.
import { useEffect, useRef } from 'react';
import { api } from './api.js';

export const ORDERS_CHANGED = 'kc:orders-changed';

export function useOrderWatcher(path, onChange, { every = 15000, enabled = true } = {}) {
  const handler = useRef(onChange);
  handler.current = onChange;
  useEffect(() => {
    if (!enabled || !path) return undefined;
    let seen = null;
    let stopped = false;
    const check = async () => {
      if (stopped) return;
      try {
        const { orders } = await api(path);
        const now = new Map(orders.map((o) => [o.id, o]));
        if (seen) {
          const changes = [];
          for (const o of orders) {
            const before = seen.get(o.id);
            if (!before) changes.push({ type: 'new', order: o });
            else if (before.status !== o.status) changes.push({ type: 'status', order: o, from: before.status });
            else if (before.payment_status !== o.payment_status) changes.push({ type: 'payment', order: o });
          }
          if (changes.length) {
            handler.current(changes);
            window.dispatchEvent(new CustomEvent(ORDERS_CHANGED));
          }
        }
        seen = now;
      } catch { /* offline or signed out: try again next time */ }
    };
    check();
    const timer = setInterval(check, every);
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [path, every, enabled]);
}

// Lets a page reload itself when the watcher noticed a change.
export function useOnOrdersChanged(reload) {
  useEffect(() => {
    window.addEventListener(ORDERS_CHANGED, reload);
    return () => window.removeEventListener(ORDERS_CHANGED, reload);
  }, [reload]);
}
