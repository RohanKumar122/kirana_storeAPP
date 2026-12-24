import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import {
  ArrowRight, Ban, CalendarPlus, ChartColumn, CircleCheck, ClipboardCheck, Crown, CreditCard, IndianRupee, KeyRound,
  LogOut, Mail, Package, Plus, ReceiptText, Save, ScrollText, ShieldAlert, ShieldCheck, Store, TrendingUp, UserCheck,
  UserPlus, Users, XCircle,
} from 'lucide-react';
import { api, patch, post, useLoad } from '../lib/api.js';
import { FEATURE_LABELS, SHOP_TYPES, dateTime, day, fromPaise, rupees, shopEmoji, toPaise } from '../lib/format.js';
import {
  AuthCard, Badge, BottomNav, Busy, Chip, ChipRow, Empty, Field, IconInput, Loader, Page, PasswordInput, SearchBar,
  SectionTitle, Segmented, Sheet, Skeleton, SortMenu, Spinner, ThemeSwitch, Thumb, Toolbar, formData, matches, useAction,
} from '../components/ui.jsx';
import { Bars, Stat } from '../components/charts.jsx';

const USAGE_SORTS = [
  { value: 'orders', label: 'Most orders' },
  { value: 'sales', label: 'Highest sales' },
  { value: 'customers', label: 'Most customers' },
  { value: 'products', label: 'Most products' },
  { value: 'name', label: 'Name A–Z' },
];

function Analytics({ user }) {
  const state = useLoad('/admin/analytics');
  const [, run] = useAction();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('orders');
  const [upgradesOnly, setUpgradesOnly] = useState(false);
  return (
    <Page title={`Namaste, ${user.name.split(' ')[0]}`} subtitle="Last 30 days"
      action={<button className="icon-btn" aria-label="Sign out" onClick={() => run(async () => { await post('/admin/logout'); window.location.assign('/admin'); })}><LogOut size={18} /></button>}>
      <Loader state={state} skeleton={<Skeleton rows={4} className="h-24" />}>{({ totals, days, usage }) => {
        const upgrade = (s) => s.suggested && s.plan && s.suggested.price_paise > s.plan.price_paise;
        const key = { orders: 'orders', sales: 'sales_paise', customers: 'customers', products: 'products' }[sort];
        const shops = usage
          .filter((s) => (!upgradesOnly || upgrade(s)) && matches(q, s.name, s.plan?.name))
          .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[key] - a[key]));
        return (
          <>
            <div className="stagger grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Orders" value={totals.orders_30d} icon={ReceiptText} />
              <Stat label="Order value" value={rupees(totals.sales_30d_paise)} icon={IndianRupee} tone="amber" />
              <Stat label="Shops" value={totals.shops} icon={Store} tone="teal" />
              <Stat label="Customers" value={totals.customers} icon={Users} tone="sky" />
              <Stat label="Active customers" value={totals.active_customers_30d} icon={UserCheck} tone="violet" />
              <Stat label="Cancelled" value={totals.cancelled_30d} icon={Ban} tone="rose" />
              <Stat label="All-time orders" value={totals.orders_all} icon={TrendingUp} tone="teal" />
              <Stat label="Plan value / month" value={rupees(totals.monthly_revenue_paise)} icon={Crown} tone="amber" />
            </div>
            <Bars title="Orders per day" icon={ChartColumn} data={days.map((d) => ({ label: day(d.day), value: d.orders }))} />
            <SectionTitle icon={TrendingUp}>Usage by shop, for pricing</SectionTitle>
            <Toolbar>
              <SearchBar value={q} onChange={setQ} placeholder="Search shop or plan" />
              <SortMenu value={sort} options={USAGE_SORTS} onChange={setSort} label="Sort shops" />
            </Toolbar>
            <ChipRow>
              <Chip active={!upgradesOnly} onClick={() => setUpgradesOnly(false)}>All shops ({usage.length})</Chip>
              <Chip icon={TrendingUp} active={upgradesOnly} onClick={() => setUpgradesOnly(true)}>Upgrade ready ({usage.filter(upgrade).length})</Chip>
            </ChipRow>
            {!shops.length && <Empty icon={Store} title="No shops match">Try another search.</Empty>}
            <div className="stagger space-y-2.5">
              {shops.map((s) => (
                <div key={s.id} className="card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <b className="truncate">{s.name}</b>
                    <Badge tone={s.expired ? 'rose' : 'green'} icon={Crown}>{s.plan?.name || 'No plan'}{s.expired ? ' (expired)' : ''}</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-1 text-center">
                    {[['Orders', s.orders], ['Sales', rupees(s.sales_paise)], ['Buyers', s.customers], ['Products', s.products]].map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-surface/50 px-1 py-1.5"><p className="truncate text-sm font-black text-brand-900">{v}</p><p className="text-[10px] font-bold text-stone-500 uppercase">{l}</p></div>
                    ))}
                  </div>
                  {upgrade(s) && <p className="mt-2 flex items-center gap-2 rounded-xl bg-amber-100/90 p-2 text-sm font-semibold text-amber-900"><TrendingUp size={16} />Usage fits {s.suggested.name} ({rupees(s.suggested.price_paise)}/month)</p>}
                </div>
              ))}
            </div>
            <ThemeSwitch />
          </>
        );
      }}</Loader>
    </Page>
  );
}

const Features = ({ selected = [], all }) => (
  <fieldset className="grid grid-cols-2 gap-2">
    <legend className="mb-1.5 text-sm font-bold text-stone-600">Features</legend>
    {all.map((f) => (
      <label key={f} className="flex cursor-pointer items-center gap-2 rounded-2xl border border-surface/80 bg-surface/60 p-2.5 text-sm font-semibold transition has-[:checked]:border-brand-300 has-[:checked]:bg-brand-50">
        <input type="checkbox" name={`f_${f}`} defaultChecked={selected.includes(f)} className="h-5 w-5 accent-brand-600" />{FEATURE_LABELS[f]}
      </label>
    ))}
  </fieldset>
);
const chosenFeatures = (form, all) => all.filter((f) => form[`f_${f}`] === 'on');

function Secret({ secret, onClose }) {
  return (
    <Sheet title="Temporary password" onClose={onClose}>
      <p className="mb-3 text-sm text-stone-600">Give this to the seller privately. It is shown only once and must be changed at first sign in.</p>
      <p className="rounded-2xl bg-ink p-5 text-center font-mono text-2xl tracking-wider text-highlight select-all">{secret.password}</p>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm"><Mail size={14} />{secret.email}</p>
    </Sheet>
  );
}

function ManageSeller({ seller, plans, all, onClose, reload, onSecret }) {
  const [busy, run] = useAction();
  const act = (fn, message) => run(async () => { await fn(); await reload(); }, message);
  return (
    <Sheet title={seller.shop_name} onClose={onClose}>
      <p className="mb-4 text-sm text-stone-500">{seller.name} · {seller.email} · {seller.phone}</p>
      <form key={`${seller.plan_id}-${seller.features}`} className="space-y-4" onSubmit={(e) => {
        const f = formData(e);
        act(() => patch(`/admin/sellers/${seller.id}`, {
          plan_id: Number(f.plan_id), product_limit: Number(f.plan_id) === seller.plan_id ? Number(f.product_limit) : undefined,
          features: Number(f.plan_id) === seller.plan_id ? chosenFeatures(f, all) : undefined,
        }), 'Saved');
      }}>
        <Field label="Plan" hint="Changing the plan applies that plan's features"><select className="input" name="plan_id" defaultValue={seller.plan_id}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {rupees(p.price_paise)}</option>)}</select></Field>
        <Field label="Product limit"><input className="input" name="product_limit" type="number" min="1" defaultValue={seller.product_limit} /></Field>
        <Features selected={seller.features} all={all} />
        <button className="btn w-full" disabled={busy}><Busy busy={busy}><Save size={18} />Save access</Busy></button>
      </form>
      <div className="mt-3 grid gap-2">
        <button className="btn-soft" disabled={busy} onClick={() => act(() => patch(`/admin/sellers/${seller.id}`, { extend_days: 30 }), 'Extended by 30 days')}><CalendarPlus size={18} />Payment received: extend 30 days{seller.plan_expires_at ? ` (now ${day(seller.plan_expires_at)})` : ''}</button>
        <button className="btn-soft" disabled={busy} onClick={() => window.confirm('Create a new temporary password?') && run(async () => onSecret({ ...(await post(`/admin/sellers/${seller.id}/reset-password`)), email: seller.email }))}><KeyRound size={18} />Reset password</button>
        <button className="btn-danger" disabled={busy} onClick={() => window.confirm('Are you sure?') && act(() => patch(`/admin/sellers/${seller.id}`, { status: seller.status === 'active' ? 'suspended' : 'active' }), 'Updated')}>
          {seller.status === 'active' ? <><Ban size={18} />Suspend seller</> : <><CircleCheck size={18} />Activate seller</>}
        </button>
      </div>
    </Sheet>
  );
}

const SELLER_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'shop', label: 'Shop name A–Z' },
  { value: 'owner', label: 'Owner name A–Z' },
  { value: 'expiry', label: 'Plan ends soonest' },
];

function Sellers({ all }) {
  const state = useLoad('/admin/sellers');
  const plans = useLoad('/admin/plans').data?.plans || [];
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(null);
  const [secret, setSecret] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [busy, run] = useAction();

  const create = (e) => {
    const f = formData(e);
    run(async () => {
      const res = await post('/admin/sellers', { ...f, plan_id: Number(f.plan_id) });
      setAdding(false);
      setSecret({ ...res, email: f.email });
      await state.reload();
    }, 'Seller created');
  };
  const sellers = state.data?.sellers;
  const current = sellers?.find((s) => s.id === managing);
  const planName = (id) => plans.find((p) => p.id === id)?.name;
  const shown = useMemo(() => (sellers || [])
    .filter((s) => status === 'all' || s.status === status)
    .filter((s) => matches(q, s.shop_name, s.name, s.email, s.phone, s.city))
    .sort((a, b) => {
      if (sort === 'shop') return (a.shop_name || '').localeCompare(b.shop_name || '');
      if (sort === 'owner') return a.name.localeCompare(b.name);
      if (sort === 'expiry') return (a.plan_expires_at || Infinity) - (b.plan_expires_at || Infinity);
      return b.id - a.id;
    }), [sellers, status, q, sort]);
  const count = (s) => sellers?.filter((x) => x.status === s).length;

  return (
    <Page title="Sellers" subtitle={sellers ? `${sellers.length} shops` : ' '} action={<button className="btn min-h-11 px-4" onClick={() => setAdding(true)}><UserPlus size={18} />New</button>}>
      <Toolbar>
        <SearchBar value={q} onChange={setQ} placeholder="Shop, owner, email, phone, city" />
        <SortMenu value={sort} options={SELLER_SORTS} onChange={setSort} label="Sort sellers" />
      </Toolbar>
      <Segmented value={status} onChange={setStatus} options={[
        { value: 'all', label: 'All', count: sellers?.length },
        { value: 'active', label: 'Active', count: count('active') },
        { value: 'suspended', label: 'Suspended', count: count('suspended') },
      ]} />
      <Loader state={state} skeleton={<Skeleton rows={5} className="h-24" />}>{() => (
        <>
          {!shown.length && <Empty icon={Users} title="No sellers found">Try a different search or filter.</Empty>}
          <div className="stagger space-y-2.5">
            {shown.map((s) => {
              const expired = s.plan_expires_at && s.plan_expires_at < Date.now();
              return (
                <button key={s.id} className="card lift flex w-full cursor-pointer items-center gap-3 p-4 text-left" onClick={() => setManaging(s.id)}>
                  <Thumb icon={shopEmoji(s.type)} size="h-12 w-12 text-2xl" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <b className="truncate">{s.shop_name}</b>
                      <Badge tone={s.status === 'active' ? 'green' : 'rose'}>{s.status}</Badge>
                    </span>
                    <span className="block truncate text-sm text-stone-600">{s.name} · {s.city || s.type}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {planName(s.plan_id) && <Badge icon={Crown}>{planName(s.plan_id)}</Badge>}
                      {s.plan_expires_at && <Badge tone={expired ? 'rose' : 'stone'}>{expired ? 'Ended' : 'Till'} {day(s.plan_expires_at)}</Badge>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}</Loader>
      {adding && (
        <Sheet title="New seller" onClose={() => setAdding(false)}>
          <form className="space-y-4" onSubmit={create}>
            <Field label="Owner name"><input className="input" name="name" required minLength={2} /></Field>
            <Field label="Email (login)"><IconInput icon={Mail} name="email" type="email" required /></Field>
            <Field label="Mobile"><input className="input" name="phone" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required /></Field>
            <Field label="Shop name"><input className="input" name="shop_name" required minLength={2} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Shop type"><select className="input" name="type">{SHOP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
              <Field label="City"><input className="input" name="city" /></Field>
            </div>
            <Field label="Plan"><select className="input" name="plan_id" required>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {rupees(p.price_paise)}</option>)}</select></Field>
            <button className="btn w-full" disabled={busy}><Busy busy={busy}><UserPlus size={18} />Create seller</Busy></button>
          </form>
        </Sheet>
      )}
      {current && <ManageSeller seller={current} plans={plans} all={all} reload={state.reload} onClose={() => setManaging(null)} onSecret={(s) => { setManaging(null); setSecret(s); }} />}
      {secret && <Secret secret={secret} onClose={() => setSecret(null)} />}
    </Page>
  );
}

function Plans({ all }) {
  const state = useLoad('/admin/plans');
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const save = (e) => {
    const f = formData(e);
    const body = {
      name: f.name, price_paise: toPaise(f.price), product_limit: Number(f.product_limit),
      monthly_order_limit: Number(f.monthly_order_limit), features: chosenFeatures(f, all),
    };
    run(async () => {
      await api(editing.id ? `/admin/plans/${editing.id}` : '/admin/plans', { method: editing.id ? 'PUT' : 'POST', body });
      setEditing(null);
      await state.reload();
    }, 'Plan saved');
  };
  return (
    <Page title="Plans" action={<button className="btn min-h-11 px-4" onClick={() => setEditing({})}><Plus size={18} />New</button>}>
      <p className="px-1 text-sm text-stone-500">Edits apply when a seller is moved to the plan. The order limit is used to suggest upgrades and never blocks orders.</p>
      <Loader state={state} skeleton={<Skeleton rows={3} className="h-32" />}>{({ plans }) => (
        <div className="stagger space-y-3">
          {plans.map((p, i) => (
            <button key={p.id} className={`lift block w-full cursor-pointer p-5 text-left ${i === plans.length - 1 && plans.length > 1 ? 'card-deep' : 'card'}`} onClick={() => setEditing(p)}>
              <span className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-2 text-xl font-black"><Crown size={20} className={i === plans.length - 1 && plans.length > 1 ? 'text-highlight' : 'text-accent-500'} />{p.name}</span>
                <span className="text-right"><b className="text-2xl font-black">{rupees(p.price_paise)}</b><span className="block text-xs opacity-70">per month</span></span>
              </span>
              <span className="mt-2 flex gap-3 text-sm font-semibold opacity-80"><span className="flex items-center gap-1"><Package size={14} />{p.product_limit} products</span><span className="flex items-center gap-1"><ReceiptText size={14} />{p.monthly_order_limit} orders/mo</span></span>
              <span className="mt-3 flex flex-wrap gap-1">
                {p.features.map((f) => <span key={f} className="inline-flex items-center gap-1 rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-bold ring-1 ring-white/30"><CircleCheck size={12} />{FEATURE_LABELS[f]}</span>)}
              </span>
            </button>
          ))}
        </div>
      )}</Loader>
      {editing && (
        <Sheet title={editing.id ? `Edit ${editing.name}` : 'New plan'} onClose={() => setEditing(null)}>
          <form className="space-y-4" onSubmit={save}>
            <Field label="Name"><input className="input" name="name" defaultValue={editing.name} required /></Field>
            <Field label="Price per month (₹)"><input className="input" name="price" type="number" min="0" defaultValue={editing.id ? fromPaise(editing.price_paise) || 0 : ''} required /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Product limit"><input className="input" name="product_limit" type="number" min="1" defaultValue={editing.product_limit} required /></Field>
              <Field label="Orders / month"><input className="input" name="monthly_order_limit" type="number" min="1" defaultValue={editing.monthly_order_limit} required /></Field>
            </div>
            <Features selected={editing.features} all={all} />
            <button className="btn w-full" disabled={busy}><Busy busy={busy}><Save size={18} />Save plan</Busy></button>
          </form>
        </Sheet>
      )}
    </Page>
  );
}

function Approvals() {
  const state = useLoad('/admin/catalog/pending');
  const [busy, run] = useAction();
  const [q, setQ] = useState('');
  const decide = (id, status) => run(async () => { await post(`/admin/catalog/${id}`, { status }); await state.reload(); }, `Product ${status}`);
  return (
    <Page title="Catalogue" subtitle="Approve to share with every shop">
      <SearchBar value={q} onChange={setQ} placeholder="Search product, brand, shop or barcode" />
      <Loader state={state} skeleton={<Skeleton rows={3} className="h-36" />}>{({ products }) => {
        const shown = products.filter((p) => matches(q, p.name, p.brand, p.shop_name, p.barcode, p.category));
        return (
          <>
            {!products.length && <Empty icon={ClipboardCheck} title="All caught up">Nothing waiting for approval.</Empty>}
            {products.length > 0 && !shown.length && <Empty icon={ClipboardCheck} title="No matches">Try another search.</Empty>}
            <div className="stagger space-y-3">
              {shown.map((p) => (
                <div key={p.id} className="card space-y-3 p-4">
                  <div className="flex gap-3">
                    <Thumb image={p.image} icon={p.icon} size="h-16 w-16 text-3xl" />
                    <div className="min-w-0">
                      <b className="block truncate">{p.name}</b>
                      <p className="text-sm text-stone-600">{[p.brand, p.unit_label, p.category].filter(Boolean).join(' · ')}</p>
                      <p className="mt-1 flex flex-wrap gap-1"><Badge icon={Store}>{p.shop_name}</Badge>{p.barcode && <Badge>{p.barcode}</Badge>}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button className="btn" disabled={busy} onClick={() => decide(p.id, 'approved')}><CircleCheck size={18} />Approve</button>
                    <button className="btn-danger" disabled={busy} onClick={() => decide(p.id, 'rejected')}><XCircle size={18} />Reject</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        );
      }}</Loader>
    </Page>
  );
}

const risky = (l) => /failed|wrong|locked|suspend|reset/.test(l.action);

function Activity() {
  const state = useLoad('/admin/audit');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [alerts, setAlerts] = useState(false);
  return (
    <Page title="Activity" subtitle="Security and admin log (latest 100)">
      <SearchBar value={q} onChange={setQ} placeholder="Search action, detail or IP" />
      <ChipRow>
        {[['', 'Everyone'], ['superadmin', 'Superadmin'], ['seller', 'Sellers'], ['customer', 'Customers']].map(([v, label]) => (
          <Chip key={v} active={role === v} onClick={() => setRole(v)}>{label}</Chip>
        ))}
        <Chip icon={ShieldAlert} active={alerts} onClick={() => setAlerts(!alerts)}>Alerts only</Chip>
      </ChipRow>
      <Loader state={state} skeleton={<Skeleton rows={6} className="h-16" />}>{({ logs }) => {
        const shown = logs.filter((l) => (!role || l.actor_role === role) && (!alerts || risky(l)) && matches(q, l.action, l.detail, l.ip));
        if (!shown.length) return <Empty icon={ScrollText} title="Nothing to show">No log entries match.</Empty>;
        return (
          <div className="card stagger divide-y divide-white/70 overflow-hidden">
            {shown.map((l) => (
              <div key={l.id} className="flex gap-3 p-3.5 text-sm">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${risky(l) ? 'bg-rose-100 text-rose-600' : 'bg-brand-100 text-brand-700'}`}>
                  {risky(l) ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}
                </span>
                <div className="min-w-0">
                  <p className={`font-bold ${risky(l) ? 'text-rose-700' : ''}`}>{l.action} <span className="font-medium text-stone-400">· {l.actor_role}</span></p>
                  {l.detail && <p className="break-all text-stone-500">{l.detail}</p>}
                  <p className="text-xs text-stone-400">{dateTime(l.created_at)} · {l.ip}</p>
                </div>
              </div>
            ))}
          </div>
        );
      }}</Loader>
    </Page>
  );
}

export default function AdminApp() {
  const [me, setMe] = useState(undefined);
  const [busy, run] = useAction();
  const load = useCallback(() => api('/admin/me').then(setMe, () => setMe(null)), []);
  useEffect(() => { load(); }, [load]);

  if (me === undefined) return <Spinner />;
  if (me === null) {
    return (
      <AuthCard title="Superadmin" subtitle="Platform control centre" icon={ShieldCheck}>
        <form className="card space-y-4 p-6" onSubmit={(e) => { const body = formData(e); run(async () => { await post('/admin/login', body); await load(); }); }}>
          <Field label="Email"><IconInput icon={Mail} type="email" name="email" autoComplete="username" required /></Field>
          <Field label="Password"><PasswordInput name="password" autoComplete="current-password" required /></Field>
          <button className="btn w-full" disabled={busy}><Busy busy={busy}>Sign in<ArrowRight size={18} /></Busy></button>
        </form>
      </AuthCard>
    );
  }
  return (
    <>
      <Routes>
        <Route index element={<Analytics user={me.user} />} />
        <Route path="sellers" element={<Sellers all={me.features} />} />
        <Route path="plans" element={<Plans all={me.features} />} />
        <Route path="catalog" element={<Approvals />} />
        <Route path="activity" element={<Activity />} />
      </Routes>
      <BottomNav items={[
        { to: '/admin', label: 'Analytics', icon: ChartColumn, end: true },
        { to: '/admin/sellers', label: 'Sellers', icon: Users },
        { to: '/admin/plans', label: 'Plans', icon: CreditCard },
        { to: '/admin/catalog', label: 'Catalogue', icon: ClipboardCheck },
        { to: '/admin/activity', label: 'Activity', icon: ScrollText },
      ]} />
    </>
  );
}
