import { useEffect, useMemo, useState } from 'react';
import {
  Banknote, Bike, CircleCheck, Clock, Footprints, History, Inbox, KeyRound, MessageCircle, NotebookPen, Phone,
  Power, Wallet, XCircle,
} from 'lucide-react';
import { patch, post, useLoad } from '../../lib/api.js';
import { STATUS, dateTime, qtyLabel, rupees } from '../../lib/format.js';
import {
  Busy, Chip, ChipRow, Empty, Loader, Page, SearchBar, Segmented, Skeleton, SortMenu, StatusPill, Toggle, Toolbar,
  formData, matches, toast, useAction,
} from '../../components/ui.jsx';
import { Stat } from '../../components/charts.jsx';
import { useOnOrdersChanged } from '../../lib/watch.js';

const NEXT = { placed: ['accepted', 'Accept order'], accepted: ['ready', 'Mark ready'], out_for_delivery: ['completed', 'Delivered'] };

function OrderCard({ order, reload }) {
  const [busy, run] = useAction();
  const [label, color] = STATUS[order.status];
  const move = (status, extra) => run(async () => { await post(`/seller/orders/${order.id}/status`, { status, ...extra }); await reload(); }, 'Order updated');
  const live = !['completed', 'cancelled', 'rejected'].includes(order.status);
  const handover = (order.status === 'ready' && order.fulfilment === 'pickup') || order.status === 'out_for_delivery';
  const next = order.status === 'ready' ? (order.fulfilment === 'delivery' ? ['out_for_delivery', 'Send for delivery'] : null) : NEXT[order.status];
  const update = encodeURIComponent(`Namaste ${order.customer_name}, your order ${order.code} is: ${label}.`);
  const isNew = order.status === 'placed';
  return (
    <article className={`card space-y-3 p-4 ${isNew ? 'ring-2 ring-amber-400' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-lg font-black text-brand-800">
            {order.customer_name?.[0]?.toUpperCase() || '?'}
          </span>
          <div className="min-w-0">
            <p className="truncate font-black">{order.customer_name}</p>
            <p className="text-xs font-semibold text-stone-500">#{order.code} · {dateTime(order.created_at)}</p>
          </div>
        </div>
        <StatusPill status={order.status} label={label} color={color} />
      </div>
      <p className="flex items-center gap-2 rounded-2xl bg-surface/50 px-3 py-2 text-sm font-bold">
        {order.fulfilment === 'pickup'
          ? <><Footprints size={16} className="shrink-0 text-brand-600" />Pickup {dateTime(order.slot_start)}</>
          : <><Bike size={16} className="shrink-0 text-violet-600" />{order.address}</>}
      </p>
      <ul className="space-y-1 rounded-2xl bg-surface/50 p-3 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-2">
            <span><b className="text-brand-800">{qtyLabel(i.qty, i.sold_by)}</b> {i.name} <span className="text-xs text-stone-500">{i.unit_label}</span></span>
            <span className="font-semibold">{rupees(i.line_total_paise)}</span>
          </li>
        ))}
      </ul>
      {order.note && <p className="flex gap-2 rounded-2xl bg-amber-50/90 p-3 text-sm"><NotebookPen size={16} className="mt-0.5 shrink-0 text-amber-600" />{order.note}</p>}
      <p className="flex items-center justify-between">
        <span className="text-xl font-black text-brand-900">{rupees(order.total_paise)}</span>
        <span className="flex items-center gap-1.5 text-sm font-bold">
          {order.payment_status === 'paid'
            ? <><CircleCheck size={16} className="text-brand-600" />Paid</>
            : order.payment_method === 'upi'
              ? <><Wallet size={16} className="text-sky-600" />UPI {order.upi_ref ? `ref ${order.upi_ref}` : 'not paid yet'}</>
              : <><Banknote size={16} className="text-amber-600" />Collect cash</>}
        </span>
      </p>
      <div className="flex gap-2">
        <a className="icon-btn" href={`tel:+91${order.customer_phone}`} aria-label="Call customer"><Phone size={18} /></a>
        <a className="icon-btn" target="_blank" rel="noreferrer" href={`https://wa.me/91${order.customer_phone}?text=${update}`} aria-label="Send WhatsApp update"><MessageCircle size={18} /></a>
        {order.payment_method === 'upi' && order.payment_status !== 'paid' && !['cancelled', 'rejected'].includes(order.status) && (
          <button className="btn-soft flex-1" disabled={busy} onClick={() => window.confirm('Have you checked that the money reached your account?') && run(async () => { await post(`/seller/orders/${order.id}/payment-received`); await reload(); }, 'Payment confirmed')}>
            <Wallet size={17} />Money received
          </button>
        )}
        {live && <button className="btn-danger ml-auto" disabled={busy} onClick={() => window.confirm('Reject this order? Stock will be added back.') && move('rejected')}><XCircle size={17} />Reject</button>}
      </div>
      {next && <button className="btn w-full" disabled={busy} onClick={() => move(next[0])}><Busy busy={busy}>{next[1]}</Busy></button>}
      {handover && (
        <form className="flex gap-2" onSubmit={(e) => { const body = formData(e); move('completed', body); }}>
          <div className="relative flex-1">
            <KeyRound size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-400" />
            <input className="input pl-11 text-center font-mono text-xl tracking-[0.4em]" name="pickup_code" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="Code" aria-label="Customer pickup code" required />
          </div>
          <button className="btn shrink-0" disabled={busy}>Hand over</button>
        </form>
      )}
    </article>
  );
}

const SORTS = [
  { value: 'due', label: 'Pickup time' },
  { value: 'newest', label: 'Newest first' },
  { value: 'amount', label: 'Highest amount' },
];
const STAGES = [
  { value: '', label: 'All' },
  { value: 'placed', label: 'New' },
  { value: 'accepted', label: 'Packing' },
  { value: 'ready', label: 'Ready' },
  { value: 'out_for_delivery', label: 'On the way' },
];

export default function Orders({ me }) {
  const [view, setView] = useState('active');
  const [open, setOpen] = useState(!!me.shop.is_open);
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [kind, setKind] = useState('');
  const [sort, setSort] = useState('due');
  const state = useLoad(`/seller/orders?view=${view}`);
  const { reload, data } = state;
  useOnOrdersChanged(reload);
  useEffect(() => { const t = setInterval(() => !document.hidden && reload(), 30000); return () => clearInterval(t); }, [reload]);

  const toggle = async (value) => {
    try { await patch('/seller/shop', { is_open: value }); setOpen(value); me.shop.is_open = value; toast(value ? 'Shop is open for orders' : 'Shop closed for orders'); } catch (e) { toast(e.message, true); }
  };

  const orders = data?.orders;
  const shown = useMemo(() => (orders || [])
    .filter((o) => view !== 'active' || !stage || o.status === stage)
    .filter((o) => !kind || o.fulfilment === kind)
    .filter((o) => matches(q, o.customer_name, o.customer_phone, o.code, ...o.items.map((i) => i.name)))
    .sort((a, b) => {
      if (sort === 'amount') return b.total_paise - a.total_paise;
      if (sort === 'newest') return b.created_at - a.created_at;
      return (a.slot_start || a.created_at) - (b.slot_start || b.created_at);
    }), [orders, view, stage, kind, q, sort]);

  const count = (s) => orders?.filter((o) => o.status === s).length || 0;
  const pending = view === 'active' && orders ? orders.reduce((s, o) => s + o.total_paise, 0) : 0;

  return (
    <Page title="Orders" subtitle={me.shop.name}>
      <div className={`card flex items-center gap-3 px-4 py-2 transition-colors duration-500 ${open ? '' : 'bg-rose-50/70'}`}>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-md transition-colors duration-500 ${open ? 'bg-cta' : 'bg-rose-500'}`}><Power size={18} /></span>
        <div className="flex-1"><Toggle label={<span><b className="block">{open ? 'Taking orders' : 'Not taking orders'}</b><span className="text-xs font-medium text-stone-500">{open ? 'Customers can order now' : 'Turn on when you are ready'}</span></span>} checked={open} onChange={toggle} /></div>
      </div>

      {view === 'active' && orders && (
        <div className="stagger grid grid-cols-3 gap-2">
          <Stat compact label="New" value={count('placed')} icon={Inbox} tone="amber" />
          <Stat compact label="In progress" value={orders.length - count('placed')} icon={Clock} tone="sky" />
          <Stat compact label="Order value" value={rupees(pending)} icon={Banknote} />
        </div>
      )}

      <Segmented value={view} onChange={(v) => { setView(v); setStage(''); }} options={[
        { value: 'active', label: 'Active', icon: Inbox, count: view === 'active' ? orders?.length : undefined },
        { value: 'done', label: 'History', icon: History },
      ]} />
      <Toolbar>
        <SearchBar value={q} onChange={setQ} placeholder="Customer, phone, item, order no." />
        <SortMenu value={sort} options={SORTS} onChange={setSort} label="Sort orders" />
      </Toolbar>
      <ChipRow>
        {view === 'active' && STAGES.map((s) => (
          <Chip key={s.value} active={stage === s.value} onClick={() => setStage(s.value)}>
            {s.label}{s.value && orders ? ` (${count(s.value)})` : ''}
          </Chip>
        ))}
        <Chip icon={Footprints} active={kind === 'pickup'} onClick={() => setKind(kind === 'pickup' ? '' : 'pickup')}>Pickup</Chip>
        <Chip icon={Bike} active={kind === 'delivery'} onClick={() => setKind(kind === 'delivery' ? '' : 'delivery')}>Delivery</Chip>
      </ChipRow>

      <Loader state={state} skeleton={<Skeleton rows={3} className="h-56" />}>{() => (
        <>
          {!shown.length && (
            <Empty icon={Inbox} title={q || stage || kind ? 'No matching orders' : view === 'active' ? 'No open orders' : 'No past orders yet'}>
              {q || stage || kind ? 'Try clearing the search or filters.' : view === 'active' ? 'New orders appear here automatically, with a sound.' : 'Completed orders will show here.'}
            </Empty>
          )}
          <div className="stagger space-y-3">{shown.map((o) => <OrderCard key={o.id} order={o} reload={reload} />)}</div>
        </>
      )}</Loader>
    </Page>
  );
}
