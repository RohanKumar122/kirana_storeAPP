import { useCallback, useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChartColumn, Lock, Mail, Package, PlusCircle, ReceiptText, Store } from 'lucide-react';
import { api, post } from '../../lib/api.js';
import { alertUser } from '../../lib/notify.js';
import { useOrderWatcher } from '../../lib/watch.js';
import { AuthCard, BottomNav, Busy, Empty, Field, IconInput, Page, PasswordForm, PasswordInput, Spinner, formData, toast, useAction } from '../../components/ui.jsx';
import Orders from './Orders.jsx';
import Products from './Products.jsx';
import AddProducts from './AddProducts.jsx';
import Insights from './Insights.jsx';
import ShopSettings from './ShopSettings.jsx';

function Login({ onDone }) {
  const [busy, run] = useAction();
  return (
    <AuthCard title="Seller portal" subtitle="Manage orders, stock and your shop" >
      <form className="card space-y-4 p-6" onSubmit={(e) => { const body = formData(e); run(async () => { await post('/seller/login', body); await onDone(); }); }}>
        <Field label="Email"><IconInput icon={Mail} type="email" name="email" autoComplete="username" placeholder="you@shop.com" required /></Field>
        <Field label="Password"><PasswordInput name="password" autoComplete="current-password" required /></Field>
        <button className="btn w-full" disabled={busy}><Busy busy={busy}>Sign in<ArrowRight size={18} /></Busy></button>
        <p className="text-center text-sm text-stone-500"><Lock size={14} className="mr-1 inline -translate-y-px" />Ask the administrator to create your shop account.</p>
      </form>
      <Link to="/" className="mt-4 flex items-center justify-center gap-1 text-sm font-bold text-brand-800"><ArrowLeft size={16} />Back to shopping</Link>
    </AuthCard>
  );
}

export default function SellerApp() {
  const [me, setMe] = useState(undefined);
  const load = useCallback(() => api('/seller/me').then(setMe, () => setMe(null)), []);
  useEffect(() => { load(); }, [load]);
  const ready = !!me && !me.user.must_change_password;

  // New orders and payment claims ring on every seller page, not only on Orders.
  useOrderWatcher('/seller/orders?view=active', (changes) => {
    for (const { type, order } of changes) {
      if (type === 'new') {
        alertUser({ title: `New order #${order.code}`, body: `${order.customer_name} · ${order.items.length} item${order.items.length > 1 ? 's' : ''}`, kind: 'new', tag: `order-${order.id}` });
        toast(`New order from ${order.customer_name}`);
      } else if (type === 'payment' && order.payment_status === 'claimed') {
        alertUser({ title: 'Customer says UPI paid', body: `Order #${order.code}: check and confirm the payment`, kind: 'info', tag: `order-${order.id}` });
      } else if (type === 'status' && order.status === 'ready') {
        toast(`Order #${order.code} is packed`); // e.g. a worker packed it
      }
    }
  }, { enabled: ready });

  if (me === undefined) return <Spinner />;
  if (me === null) return <Login onDone={load} />;
  if (me.user.must_change_password) {
    return (
      <AuthCard title="Welcome!" subtitle="Set your own password to continue" >
        <PasswordForm path="/seller/password" onDone={load} title="Replace the temporary password" />
      </AuthCard>
    );
  }
  const insights = me.features.includes('insights');
  return (
    <>
      <Routes>
        <Route index element={<Orders me={me} />} />
        <Route path="products" element={<Products />} />
        <Route path="add" element={<AddProducts me={me} />} />
        <Route path="insights" element={insights ? <Insights /> : <Page title="Insights"><Empty icon={ChartColumn} title="Part of a higher plan">Sales insights are part of a higher plan. Ask your administrator.</Empty></Page>} />
        <Route path="shop" element={<ShopSettings me={me} reload={load} />} />
      </Routes>
      <BottomNav items={[
        { to: '/seller', label: 'Orders', icon: ReceiptText, end: true },
        { to: '/seller/products', label: 'Products', icon: Package },
        { to: '/seller/add', label: 'Add', icon: PlusCircle },
        { to: '/seller/insights', label: 'Insights', icon: ChartColumn },
        { to: '/seller/shop', label: 'My shop', icon: Store },
      ]} />
    </>
  );
}
