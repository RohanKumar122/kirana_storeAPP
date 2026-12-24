// Worker (staff) app: a shop worker signs in with phone + password and packs orders.
// Workers never see prices, totals, customer phone numbers or pickup codes.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bike, Check, Clock, Footprints, Hourglass, LogOut, NotebookPen, PackageCheck, PackageOpen, Settings } from 'lucide-react';
import { api, post, useLoad } from '../lib/api.js';
import { dateTime, qtyLabel } from '../lib/format.js';
import { alertUser } from '../lib/notify.js';
import { useOnOrdersChanged, useOrderWatcher } from '../lib/watch.js';
import {
  AlertSettings, AuthCard, Badge, Busy, Empty, Field, Loader, PasswordInput, SearchBar, Segmented, Sheet, Skeleton,
  Spinner, ThemeSwitch, formData, matches, toast, useAction,
} from '../components/ui.jsx';

function Login({ onDone }) {
  const [busy, run] = useAction();
  return (
    <AuthCard title="Worker sign in" subtitle="See and pack your shop's orders">
      <form className="card space-y-4 p-6" onSubmit={(e) => { const body = formData(e); run(async () => { await post('/staff/login', body); await onDone(); }); }}>
        <Field label="Mobile number">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 font-semibold text-stone-500">+91</span>
            <input className="input pl-14" name="phone" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} autoComplete="username" required />
          </div>
        </Field>
        <Field label="Password"><PasswordInput name="password" autoComplete="current-password" required /></Field>
        <button className="btn w-full" disabled={busy}><Busy busy={busy}>Sign in<ArrowRight size={18} /></Busy></button>
        <p className="text-center text-sm text-stone-500">Your shop owner gives you this login.</p>
      </form>
      <Link to="/" className="mt-4 flex items-center justify-center gap-1 text-sm font-bold text-brand-800"><ArrowLeft size={16} />Back to shopping</Link>
    </AuthCard>
  );
}

function PackCard({ order, reload }) {
  const [busy, run] = useAction();
  const [done, setDone] = useState({}); // ticked items, only on this phone
  const ticked = order.items.filter((i) => done[i.id]).length;
  const all = ticked === order.items.length;
  const toPack = order.status === 'accepted';
  return (
    <article className={`card space-y-3 p-4 ${toPack ? '' : 'opacity-90'}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-extrabold">#{order.code} <span className="font-semibold text-stone-500">· {order.customer_name}</span></p>
          <p className="flex items-center gap-1.5 text-sm text-stone-600">
            {order.fulfilment === 'delivery' ? <><Bike size={15} />Home delivery</> : <><Footprints size={15} />Pickup {order.slot_start ? dateTime(order.slot_start) : ''}</>}
          </p>
        </div>
        {order.status === 'placed' && <Badge tone="amber" icon={Hourglass}>Waiting for shop</Badge>}
        {order.status === 'ready' && <Badge tone="green" icon={PackageCheck}>Packed</Badge>}
        {toPack && <Badge tone="sky" icon={PackageOpen}>{ticked}/{order.items.length} packed</Badge>}
      </div>
      {order.note && <p className="flex gap-2 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900"><NotebookPen size={16} className="mt-0.5 shrink-0" />{order.note}</p>}
      <ul className="divide-y divide-stone-100">
        {order.items.map((i) => (
          <li key={i.id}>
            <label className={`flex items-center gap-3 py-2.5 ${toPack ? 'cursor-pointer' : ''}`}>
              {toPack && (
                <input type="checkbox" checked={!!done[i.id]} onChange={(e) => setDone({ ...done, [i.id]: e.target.checked })}
                  className="h-6 w-6 shrink-0 cursor-pointer accent-[var(--color-cta)]" />
              )}
              <span className={`flex-1 font-semibold ${done[i.id] ? 'text-stone-400 line-through' : ''}`}>{i.name}<span className="block text-xs font-normal text-stone-500">{i.unit_label}</span></span>
              <span className="rounded-lg bg-stone-100 px-2.5 py-1 text-base font-extrabold">{i.sold_by === 'weight' ? qtyLabel(i.qty, 'weight') : `× ${i.qty}`}</span>
            </label>
          </li>
        ))}
      </ul>
      {toPack && (
        <button className="btn w-full" disabled={busy}
          onClick={() => (all || window.confirm('Not every item is ticked. Mark the order packed anyway?')) && run(async () => { await post(`/staff/orders/${order.id}/packed`); await reload(); }, `Order #${order.code} packed`)}>
          <Busy busy={busy}><Check size={18} />Mark packed</Busy>
        </button>
      )}
    </article>
  );
}

function Settings_({ onClose, onLogout }) {
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="space-y-3">
        <AlertSettings what="new orders to pack" />
        <ThemeSwitch />
        <button className="btn-danger w-full" onClick={onLogout}><LogOut size={18} />Sign out</button>
      </div>
    </Sheet>
  );
}

function Board({ me, onLogout }) {
  const state = useLoad('/staff/orders');
  const { reload } = state;
  const [view, setView] = useState('pack');
  const [q, setQ] = useState('');
  const [settings, setSettings] = useState(false);
  useOnOrdersChanged(reload);

  useOrderWatcher('/staff/orders', (changes) => {
    for (const { type, order } of changes) {
      if ((type === 'status' || type === 'new') && order.status === 'accepted') {
        alertUser({ title: `Pack order #${order.code}`, body: `${order.items.length} item${order.items.length > 1 ? 's' : ''} for ${order.customer_name}`, kind: 'new', tag: `pack-${order.id}` });
        toast(`New order to pack: #${order.code}`);
      }
    }
  }, { every: 12000 });

  const orders = useMemo(() => state.data?.orders || [], [state.data]);
  const count = (s) => orders.filter((o) => o.status === s).length;
  const shown = orders
    .filter((o) => (view === 'pack' ? o.status === 'accepted' : view === 'waiting' ? o.status === 'placed' : o.status === 'ready'))
    .filter((o) => matches(q, o.code, o.customer_name, ...o.items.map((i) => i.name)));

  return (
    <main className="mx-auto max-w-2xl space-y-3 px-4 pb-12">
      <header className="-mx-4 flex items-center gap-3 bg-header px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-wide text-stone-800/80 uppercase">Packing · {me.user.name}</p>
          <h1 className="truncate text-2xl font-black text-stone-900">{me.shop.name}</h1>
        </div>
        <button type="button" aria-label="Settings" onClick={() => setSettings(true)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-stone-900 text-white"><Settings size={20} /></button>
      </header>
      <Segmented value={view} onChange={setView} options={[
        { value: 'pack', label: 'To pack', count: count('accepted') },
        { value: 'waiting', label: 'Waiting', count: count('placed') },
        { value: 'packed', label: 'Packed', count: count('ready') },
      ]} />
      <SearchBar value={q} onChange={setQ} placeholder="Search order no., name or item" />
      <Loader state={state} skeleton={<Skeleton rows={3} className="h-44" />}>{() => (
        <>
          {!shown.length && (
            <Empty icon={view === 'pack' ? PackageCheck : view === 'waiting' ? Clock : PackageOpen}
              title={view === 'pack' ? 'Nothing to pack' : view === 'waiting' ? 'No orders waiting' : 'Nothing packed yet'}>
              {view === 'pack' ? 'You will hear a sound when the shop accepts a new order.' : view === 'waiting' ? 'New orders show here until the shop accepts them.' : 'Packed orders wait here for pickup or delivery.'}
            </Empty>
          )}
          <div className="stagger space-y-3">{shown.map((o) => <PackCard key={o.id} order={o} reload={reload} />)}</div>
        </>
      )}</Loader>
      {settings && <Settings_ onClose={() => setSettings(false)} onLogout={onLogout} />}
    </main>
  );
}

export default function StaffApp() {
  const [me, setMe] = useState(undefined);
  const load = useCallback(() => api('/staff/me').then(setMe, () => setMe(null)), []);
  useEffect(() => { load(); }, [load]);
  const logout = async () => {
    try { await post('/staff/logout'); } catch { /* already signed out */ }
    setMe(null);
  };
  if (me === undefined) return <Spinner />;
  if (me === null) return <Login onDone={load} />;
  return <Board me={me} onLogout={logout} />;
}
