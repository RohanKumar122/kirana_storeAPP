import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Apple, ArrowLeft, ArrowRight, Banknote, Bike, Carrot, ChevronRight, Clock, Compass, Croissant, ExternalLink, Footprints,
  HardHat, Heart, LayoutGrid, LogOut, MapPin, MessageCircle, Milk, Minus, NotebookPen, PackageSearch, Phone, Pin, PinOff,
  Plus, ReceiptText, ShoppingBag, ShoppingBasket, ShoppingCart, Store, Trash2, Truck, User, UserRound, Wallet, X,
} from 'lucide-react';
import { api, patch, post, useLoad } from '../lib/api.js';
import { clearCart, setQty, useCart } from '../lib/cart.js';
import { STATUS, dateTime, lineTotal, qtyLabel, rupees, shopEmoji } from '../lib/format.js';
import { alertUser, chime } from '../lib/notify.js';
import { useOnOrdersChanged, useOrderWatcher } from '../lib/watch.js';
import {
  ActionSheet, AlertSettings, Badge, BottomNav, Busy, Chip, Empty, Field, Loader, Logo, Page, Pager,
  PasswordForm, PasswordInput, SearchBar, SectionTitle, Segmented, Skeleton, SortMenu, StatusPill, ThemeSwitch, Thumb,
  Toolbar, formData, matches, toast, useAction, useDebounced, useLongPress,
} from '../components/ui.jsx';

const TYPES = [
  { value: '', label: 'All', icon: LayoutGrid },
  { value: 'kirana', label: 'Kirana', icon: ShoppingBasket },
  { value: 'vegetable', label: 'Veggies', icon: Carrot },
  { value: 'fruit', label: 'Fruits', icon: Apple },
  { value: 'dairy', label: 'Dairy', icon: Milk },
  { value: 'bakery', label: 'Bakery', icon: Croissant },
];
const SHOP_SORTS = [
  { value: 'open', label: 'Open shops first' },
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'newest', label: 'Newest shops' },
];
const PRODUCT_SORTS = [
  { value: 'name', label: 'Relevance (A to Z)' },
  { value: 'price_low', label: 'Price (low to high)' },
  { value: 'price_high', label: 'Price (high to low)' },
];
const SHOP_HINTS = ['Gupta Kirana', 'bakery', 'Lanka', 'dairy', 'Godowlia', '221005'];
const PRODUCT_HINTS = ['atta', 'milk', 'rice', 'sugar', 'oil', 'biscuits'];

const priceUnit = (p) => (p.sold_by === 'weight' ? '/kg' : '');
const off = (p) => (p.mrp_paise > p.price_paise ? Math.round(((p.mrp_paise - p.price_paise) / p.mrp_paise) * 100) : 0);
const firstName = (name) => name?.split(' ')[0] || '';
const initials = (name) => name?.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/* ---------- Pinned (favourite) shops ---------- */

const Favorites = createContext(null);
const useFavorites = () => useContext(Favorites);

function useFavoriteStore(user) {
  const [shops, setShops] = useState([]);
  const load = useCallback(() => {
    if (!user) { setShops([]); return; }
    api('/customer/favorites').then((d) => setShops(d.shops), () => {});
  }, [user]);
  useEffect(load, [load]);
  const ids = useMemo(() => new Set(shops.map((s) => s.id)), [shops]);
  const toggle = async (shop) => {
    const pinned = ids.has(shop.id);
    // Optimistic: update at once, undo if the server refuses.
    setShops((list) => (pinned ? list.filter((s) => s.id !== shop.id) : [shop, ...list]));
    try {
      await api(`/customer/favorites/${shop.id}`, { method: pinned ? 'DELETE' : 'PUT' });
      toast(pinned ? `${shop.name} unpinned` : `${shop.name} pinned to top`);
    } catch (e) {
      toast(e.message, true);
      load();
    }
  };
  return { shops, ids, toggle, signedIn: !!user };
}

// Long press menu for a shop: pin/unpin, open, call.
function useShopMenu() {
  const fav = useFavorites();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(null);
  const sheet = menu && (
    <ActionSheet title={menu.name} subtitle={[menu.area, menu.city].filter(Boolean).join(', ')} onClose={() => setMenu(null)}
      actions={[
        fav.signedIn
          ? fav.ids.has(menu.id)
            ? { label: 'Unpin shop', icon: PinOff, hint: 'Remove from the top of your list', onClick: () => fav.toggle(menu) }
            : { label: 'Pin to top', icon: Pin, hint: 'Always show this shop first', onClick: () => fav.toggle(menu) }
          : { label: 'Sign in to pin shops', icon: Pin, hint: 'Pinned shops stay on top on every device', onClick: () => navigate('/account') },
        { label: 'Open shop', icon: ExternalLink, onClick: () => navigate(`/s/${menu.slug}`) },
        { label: 'Call shop', icon: Phone, onClick: () => window.location.assign(`tel:+91${menu.phone}`) },
      ]} />
  );
  return [setMenu, sheet];
}

/* ---------- Home ---------- */

function ShopCard({ s, onMenu }) {
  const fav = useFavorites();
  const press = useLongPress(() => onMenu(s));
  const pinned = fav.ids.has(s.id);
  return (
    <Link to={`/s/${s.slug}`} {...press} className="card lift no-callout group relative flex items-center gap-3.5 p-3">
      <div className="relative">
        <Thumb image={s.shop_photo || s.owner_photo} icon={shopEmoji(s.type)} size="h-[72px] w-[72px] text-4xl" />
        {!s.is_open && <span className="absolute inset-0 flex items-end justify-center rounded-xl bg-ink/45 pb-1 text-[10px] font-bold text-white">CLOSED</span>}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate pr-6 text-[17px] leading-tight font-bold">{s.name}</h3>
        <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-stone-500"><MapPin size={13} className="shrink-0" />{[s.area, s.city].filter(Boolean).join(', ') || s.owner_name}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Badge tone={s.is_open ? 'green' : 'rose'}>{s.is_open ? 'Open now' : 'Closed'}</Badge>
          {s.delivery_enabled && <Badge tone="violet" icon={Truck}>Delivery</Badge>}
          {s.open_time && <Badge icon={Clock}>{s.open_time}–{s.close_time}</Badge>}
        </div>
      </div>
      {pinned
        ? <Pin size={16} className="absolute top-3 right-3 fill-brand-600 text-brand-600" aria-label="Pinned" />
        : <ChevronRight size={18} className="shrink-0 text-stone-300" />}
    </Link>
  );
}

function PinTip() {
  const [hidden, setHidden] = useState(() => { try { return !!localStorage.getItem('kc_pin_tip'); } catch { return true; } });
  if (hidden) return null;
  const close = () => { try { localStorage.setItem('kc_pin_tip', '1'); } catch { /* ignore */ } setHidden(true); };
  return (
    <div className="flex animate-fade-up items-center gap-3 rounded-2xl bg-accent-50 p-3 text-sm text-accent-900">
      <Pin size={18} className="shrink-0" />
      <p className="flex-1"><b>Tip:</b> press and hold a shop to pin it. Pinned shops always stay on top.</p>
      <button type="button" aria-label="Dismiss tip" onClick={close} className="cursor-pointer rounded-full p-1 hover:bg-accent-100"><X size={16} /></button>
    </div>
  );
}

function HomeHeader({ user, q, setQ, sort, setSort, type, setType }) {
  return (
    <>
    {/* Greeting scrolls away; search, sort and the shop-type tabs below stay pinned to the top. */}
    <div className="-mx-4 bg-header px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wide text-stone-800/80 uppercase">Kirana Connect</p>
          <h1 className="text-[22px] leading-tight font-black tracking-tight text-stone-900">Order from nearby shops</h1>
          <p className="truncate text-sm font-medium text-stone-800/80">
            {user ? `Hi ${firstName(user.name)} · ` : ''}Pick up without waiting in line
          </p>
        </div>
        <Link to="/account" aria-label="Account" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white dark:bg-stone-100 dark:text-stone-900">
          {user ? initials(user.name) || <UserRound size={20} /> : <UserRound size={20} />}
        </Link>
      </div>
    </div>
    <div className="sticky top-0 z-10 -mx-4 border-b border-black/5 bg-header px-4 pt-3 pb-1">
      <div>
        <Toolbar>
          <SearchBar value={q} onChange={setQ} placeholder="Search for" hints={SHOP_HINTS} className="[&_.input]:border-transparent" />
          <SortMenu value={sort} options={SHOP_SORTS} onChange={setSort} title="Sort shops by" />
        </Toolbar>
      </div>
      <div className="scroll-row -mx-4 mt-2 flex overflow-x-auto px-1" role="tablist">
        {TYPES.map(({ value, label, icon: Icon }) => {
          const on = type === value;
          return (
            <button key={value} type="button" role="tab" aria-selected={on} onClick={() => { setType(value); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className={`relative flex min-w-[58px] flex-1 shrink-0 cursor-pointer flex-col items-center gap-1 px-1.5 pt-2 pb-2.5 text-[13px] transition ${on ? 'font-bold text-stone-900' : 'font-medium text-stone-800/70'}`}>
              <Icon size={22} strokeWidth={on ? 2.3 : 1.8} />
              {label}
              {on && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full bg-stone-900" />}
            </button>
          );
        })}
      </div>
    </div>
    </>
  );
}

function Home({ user }) {
  const fav = useFavorites();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('open');
  const [page, setPage] = useState(1);
  const term = useDebounced(q);
  const state = useLoad(`/shops?page=${page}&sort=${sort}${type ? `&type=${type}` : ''}&q=${encodeURIComponent(term)}`);
  const [openMenu, menu] = useShopMenu();
  const reset = (fn) => (v) => { fn(v); setPage(1); };
  const searching = !!term.trim();
  const pinned = fav.shops.filter((s) => (!type || s.type === type));
  const showPinned = !searching && page === 1 && pinned.length > 0;

  return (
    <main className="mx-auto max-w-2xl px-4 pb-40">
      <HomeHeader user={user} q={q} setQ={reset(setQ)} sort={sort} setSort={reset(setSort)} type={type} setType={reset(setType)} />
      <div className="mt-4 space-y-3">
        {showPinned && (
          <section className="space-y-2.5">
            <SectionTitle icon={Pin} action={<span className="text-xs font-semibold text-stone-500">Hold to unpin</span>}>Pinned shops</SectionTitle>
            <div className="stagger space-y-2.5">{pinned.map((s) => <ShopCard key={s.id} s={s} onMenu={openMenu} />)}</div>
          </section>
        )}
        {!searching && fav.signedIn && !fav.shops.length && <PinTip />}
        <Loader state={state} skeleton={<Skeleton rows={5} className="h-24" />}>{({ shops, more }) => {
          const rest = showPinned ? shops.filter((s) => !fav.ids.has(s.id)) : shops;
          return (
            <section className="space-y-2.5">
              <SectionTitle icon={Store}>{searching ? `Results for “${term}”` : type ? `${TYPES.find((t) => t.value === type).label} shops` : 'All shops'}</SectionTitle>
              {!shops.length && <Empty icon={PackageSearch} title="No shops found">Try another name, area or pincode.</Empty>}
              <div className="stagger space-y-2.5">{rest.map((s) => <ShopCard key={s.id} s={s} onMenu={openMenu} />)}</div>
              <Pager page={page} more={more} onPage={setPage} />
            </section>
          );
        }}</Loader>
      </div>
      {menu}
    </main>
  );
}

function PinnedPage({ user }) {
  const fav = useFavorites();
  const [openMenu, menu] = useShopMenu();
  return (
    <Page title="Pinned shops" subtitle="Your favourite shops, always on top">
      {user === null && <Empty icon={Pin} title="Sign in to pin shops" action={<Link to="/account" className="btn">Sign in</Link>}>Pinned shops stay on top on every device.</Empty>}
      {user && !fav.shops.length && (
        <Empty icon={Heart} title="No pinned shops yet" action={<Link to="/" className="btn"><Store size={18} />Browse shops</Link>}>
          Press and hold any shop, then choose <b>Pin to top</b>.
        </Empty>
      )}
      <div className="stagger space-y-2.5">{fav.shops.map((s) => <ShopCard key={s.id} s={s} onMenu={openMenu} />)}</div>
      {menu}
    </Page>
  );
}

/* ---------- Shop ---------- */

function Stepper({ shop, product, size = 'md' }) {
  const cart = useCart();
  const qty = cart.shop?.id === shop.id ? cart.items[product.id]?.qty || 0 : 0;
  const step = product.sold_by === 'weight' ? 250 : 1;
  const max = product.sold_by === 'weight' ? 25000 : Math.min(50, product.left ?? 50);
  const h = size === 'sm' ? 'h-8 min-w-[60px]' : 'h-9 min-w-[72px]';
  if (!qty) {
    return (
      <button className={`btn-outline ${h} px-2`} disabled={!shop.is_open || product.in_stock === false}
        onClick={() => setQty(shop, product, step)} aria-label={`Add ${product.name}`}>
        ADD
      </button>
    );
  }
  return (
    <div className={`flex ${h} shrink-0 animate-pop items-center justify-between rounded-lg bg-cta text-white`}>
      <button className="flex h-full w-7 cursor-pointer items-center justify-center" aria-label={`Less ${product.name}`} onClick={() => setQty(shop, product, qty - step)}>
        <Minus size={15} strokeWidth={3} />
      </button>
      <span key={qty} className="animate-pop px-0.5 text-center text-sm font-extrabold">{product.sold_by === 'weight' ? qtyLabel(qty, 'weight') : qty}</span>
      <button className="flex h-full w-7 cursor-pointer items-center justify-center disabled:opacity-40" aria-label={`More ${product.name}`} disabled={qty + step > max} onClick={() => setQty(shop, product, qty + step)}>
        <Plus size={15} strokeWidth={3} />
      </button>
    </div>
  );
}

function ShopHeader({ shop }) {
  const fav = useFavorites();
  const navigate = useNavigate();
  const pinned = fav.ids.has(shop.id);
  return (
    <section className="card animate-fade-up overflow-hidden">
      {shop.shop_photo && <img src={shop.shop_photo} alt={shop.name} className="h-36 w-full object-cover" />}
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <Thumb image={shop.owner_photo} icon={shopEmoji(shop.type)} size="h-14 w-14 text-3xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-tight font-extrabold">{shop.name}</h1>
            <p className="truncate text-sm text-stone-500">{shop.owner_name}{shop.tagline ? ` · ${shop.tagline}` : ''}</p>
          </div>
          <button type="button" onClick={() => (fav.signedIn ? fav.toggle(shop) : navigate('/account'))}
            aria-pressed={pinned} aria-label={pinned ? 'Unpin shop' : 'Pin shop'}
            className={`icon-btn h-10 w-10 ${pinned ? 'border-brand-600 bg-brand-50 text-brand-700' : ''}`}>
            <Pin size={18} className={pinned ? 'fill-brand-600' : ''} />
          </button>
        </div>
        <p className="flex gap-2 text-sm text-stone-600"><MapPin size={16} className="mt-0.5 shrink-0 text-stone-400" />{[shop.address, shop.city, shop.pincode].filter(Boolean).join(', ')}</p>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={shop.is_open ? 'green' : 'rose'}>{shop.is_open ? 'Taking orders' : 'Closed now'}</Badge>
          <Badge icon={Clock}>{shop.open_time} – {shop.close_time}</Badge>
          {shop.min_order_paise > 0 && <Badge tone="amber" icon={ShoppingBag}>Min. {rupees(shop.min_order_paise)}</Badge>}
          {shop.delivery_enabled && <Badge tone="violet" icon={Truck}>Delivery {shop.delivery_fee_paise ? rupees(shop.delivery_fee_paise) : 'free'}{shop.free_delivery_above_paise ? `, free above ${rupees(shop.free_delivery_above_paise)}` : ''}</Badge>}
          {shop.upi_id && <Badge tone="sky" icon={Wallet}>UPI</Badge>}
        </div>
        <div className="flex gap-2">
          <a className="btn-soft min-h-10 flex-1 text-sm" href={`tel:+91${shop.phone}`}><Phone size={16} />Call</a>
          {shop.whatsapp && <a className="btn-soft min-h-10 flex-1 text-sm" target="_blank" rel="noreferrer" href={`https://wa.me/91${shop.whatsapp}`}><MessageCircle size={16} />WhatsApp</a>}
        </div>
        {!shop.is_open && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">This shop is not taking orders right now. You can still look around.</p>}
      </div>
    </section>
  );
}

function ProductCard({ shop, p }) {
  const discount = off(p);
  return (
    <div className={`card flex flex-col p-2.5 ${p.in_stock ? '' : 'opacity-60'}`}>
      <div className="tile relative flex aspect-square items-center justify-center overflow-hidden text-5xl">
        {p.image ? <img src={p.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : p.icon}
        {discount > 0 && <span className="absolute top-0 left-2 rounded-b-md bg-sky-600 px-1.5 pt-0.5 pb-1 text-center text-[10px] leading-tight font-extrabold text-white">{discount}%<br />OFF</span>}
        {!p.in_stock && <span className="absolute inset-x-2 bottom-2 rounded-md bg-ink/70 py-0.5 text-center text-[11px] font-bold text-white">Out of stock</span>}
      </div>
      <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-[13px] leading-tight font-semibold">{p.name}</p>
      <p className="truncate text-xs text-stone-500">{p.unit_label}{p.brand ? ` · ${p.brand}` : ''}</p>
      {p.in_stock && p.left !== null && <p className="text-[11px] font-semibold text-amber-700">Only {p.left} left</p>}
      <div className="mt-auto flex items-end justify-between gap-1 pt-2">
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-extrabold">{rupees(p.price_paise)}<span className="text-[11px] font-medium text-stone-500">{priceUnit(p)}</span></p>
          {discount > 0 && <s className="text-[11px] text-stone-400">{rupees(p.mrp_paise)}</s>}
        </div>
        <Stepper shop={shop} product={p} size="sm" />
      </div>
    </div>
  );
}

function CategoryTile({ c, onClick }) {
  return (
    <button type="button" onClick={onClick} className="group flex cursor-pointer flex-col items-center gap-1.5 text-center">
      <span className="tile flex aspect-square w-full items-center justify-center text-[40px] transition group-active:scale-95">{c.icon}</span>
      <span className="line-clamp-2 text-xs leading-tight font-semibold">{c.name}</span>
    </button>
  );
}

function CategoryRail({ categories, active, onPick, showAll }) {
  const items = [...(showAll ? [{ id: null, name: 'All results', icon: '🔍' }] : []), ...categories];
  return (
    <nav aria-label="Categories" className="scroll-row sticky top-[4.75rem] -ml-4 max-h-[calc(100vh-11rem)] w-[78px] shrink-0 self-start overflow-y-auto rounded-r-2xl border-r border-stone-200/80 bg-surface">
      {items.map((c) => {
        const on = active === c.id;
        return (
          <button key={c.id ?? 'all'} type="button" onClick={() => onPick(c.id)} aria-current={on}
            className={`relative flex w-full cursor-pointer flex-col items-center gap-1 px-1 py-2.5 text-center transition ${on ? 'bg-brand-50' : ''}`}>
            {on && <span className="absolute top-2 right-0 bottom-2 w-1 rounded-l-full bg-brand-600" />}
            <span className={`flex h-11 w-11 items-center justify-center rounded-full text-2xl ${on ? 'bg-surface' : 'tile'}`}>{c.icon}</span>
            <span className={`line-clamp-2 text-[11px] leading-tight ${on ? 'font-bold text-brand-800' : 'font-medium text-stone-600'}`}>{c.name}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Shop() {
  const { slug } = useParams();
  const state = useLoad(`/shops/${encodeURIComponent(slug)}`);
  return (
    <main className="mx-auto max-w-2xl px-4 pb-40">
      <Loader state={state} skeleton={<div className="pt-16"><Skeleton rows={3} className="h-40" /></div>}>{(d) => <ShopBody {...d} />}</Loader>
    </main>
  );
}

function ShopBody({ shop, categories }) {
  const [category, setCategory] = useState(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const term = useDebounced(q);
  const browsing = category || term.trim();
  const state = useLoad(browsing
    ? `/shops/${shop.slug}/products?page=${page}&sort=${sort}${category ? `&category=${category}` : ''}&q=${encodeURIComponent(term)}`
    : null);
  const pick = (value) => { setCategory(value); setPage(1); window.scrollTo({ top: 0 }); };
  const current = categories.find((c) => c.id === category);
  const back = () => { setCategory(null); setQ(''); };

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-canvas/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur">
        {browsing
          ? <button type="button" onClick={back} aria-label="Back to categories" className="icon-btn h-12 w-12"><ArrowLeft size={20} /></button>
          : <Link to="/" aria-label="All shops" className="icon-btn h-12 w-12"><ArrowLeft size={20} /></Link>}
        <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search for" hints={PRODUCT_HINTS} />
        {browsing && <SortMenu value={sort} options={PRODUCT_SORTS} onChange={(v) => { setSort(v); setPage(1); }} title="Sort products by" />}
      </div>
      {!browsing ? (
        <div className="space-y-4">
          <ShopHeader shop={shop} />
          <SectionTitle>Shop by category</SectionTitle>
          {categories.length
            ? <div className="stagger grid grid-cols-4 gap-x-2.5 gap-y-4">{categories.map((c) => <CategoryTile key={c.id} c={c} onClick={() => pick(c.id)} />)}</div>
            : <Empty icon={PackageSearch} title="Nothing listed yet">This shop has not added products.</Empty>}
        </div>
      ) : (
        <div className="flex gap-3">
          <CategoryRail categories={categories} active={category} onPick={pick} showAll={!!term.trim()} />
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm font-bold">{current ? current.name : `Results for “${term}”`}<span className="font-normal text-stone-500">{state.data ? ` · ${state.data.products.length}${state.data.more ? '+' : ''} items` : ''}</span></p>
            <Loader state={state} skeleton={<div className="grid grid-cols-2 gap-2.5">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}</div>}>{({ products, more }) => (
              <>
                {!products.length && <Empty icon={PackageSearch} title="Nothing found">Try a different word or category.</Empty>}
                <div className="grid grid-cols-2 gap-2.5">{products.map((p) => <ProductCard key={p.id} shop={shop} p={p} />)}</div>
                <Pager page={page} more={more} onPage={setPage} />
              </>
            )}</Loader>
          </div>
        </div>
      )}
    </>
  );
}

// Floating "View cart" bar, shown on every customer page except the cart itself.
function CartBar() {
  const cart = useCart();
  const { pathname } = useLocation();
  const items = Object.values(cart.items);
  if (!items.length || pathname === '/cart') return null;
  const total = items.reduce((s, i) => s + lineTotal(i.price_paise, i.qty, i.sold_by), 0);
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-[5.6rem] z-20 flex justify-center px-4">
      <Link to="/cart" className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-center gap-3 rounded-2xl bg-cta py-2.5 pr-3 pl-2.5 text-white shadow-lg">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><ShoppingCart size={20} /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-bold">{items.length} item{items.length > 1 ? 's' : ''} · {rupees(total)}</span>
          <span className="block truncate text-xs text-white/80">from {cart.shop.name}</span>
        </span>
        <span className="flex items-center gap-0.5 font-bold">View cart<ChevronRight size={18} /></span>
      </Link>
    </div>
  );
}

/* ---------- Sign in ---------- */

function AuthForm({ onDone }) {
  const [mode, setMode] = useState('login');
  const [busy, run] = useAction();
  const submit = (e) => {
    const body = formData(e);
    run(async () => onDone((await post(`/customer/${mode}`, body)).user), mode === 'login' ? 'Welcome back!' : 'Account created');
  };
  return (
    <form onSubmit={submit} className="card animate-fade-up space-y-4 p-5">
      <div className="flex items-center gap-3">
        <Logo size={44} />
        <div>
          <h2 className="text-lg font-bold">{mode === 'login' ? 'Sign in to continue' : 'Create your account'}</h2>
          <p className="text-sm text-stone-500">Order, track and pin your favourite shops</p>
        </div>
      </div>
      <Segmented value={mode} onChange={setMode} options={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'New account' }]} />
      {mode === 'register' && <Field label="Your name"><input className="input" name="name" minLength={2} maxLength={80} autoComplete="name" required /></Field>}
      <Field label="Mobile number">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 font-semibold text-stone-500">+91</span>
          <input className="input pl-14" name="phone" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} autoComplete="tel-national" placeholder="98765 43210" required />
        </div>
      </Field>
      <Field label="Password" hint={mode === 'register' ? 'At least 8 characters' : ''}>
        <PasswordInput name="password" minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
      </Field>
      <button className="btn w-full" disabled={busy}><Busy busy={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</Busy></button>
    </form>
  );
}

/* ---------- Cart & checkout ---------- */

function Checkout({ shop, user }) {
  const cart = useCart();
  const navigate = useNavigate();
  const slotsState = useLoad(`/shops/${shop.slug}/slots`);
  const [fulfilment, setFulfilment] = useState('pickup');
  const [payment, setPayment] = useState('cash');
  const [slot, setSlot] = useState('');
  const [busy, run] = useAction();
  const items = Object.values(cart.items);
  const subtotal = items.reduce((s, i) => s + lineTotal(i.price_paise, i.qty, i.sold_by), 0);
  const delivery = fulfilment === 'delivery' && shop.delivery_enabled;
  const free = shop.free_delivery_above_paise && subtotal >= shop.free_delivery_above_paise;
  const fee = delivery && !free ? shop.delivery_fee_paise : 0;
  const slots = slotsState.data?.slots || [];
  const chosen = slots.includes(Number(slot)) ? Number(slot) : slots[0];
  const short = shop.min_order_paise - subtotal;

  const submit = (e) => {
    const { address, note } = formData(e);
    run(async () => {
      await post('/customer/orders', {
        shop_id: shop.id, client_ref: cart.ref, fulfilment: delivery ? 'delivery' : 'pickup', payment_method: payment,
        ...(delivery ? { address } : { slot_start: chosen }), note,
        items: items.map((i) => ({ shop_product_id: i.id, qty: i.qty })),
      });
      chime('good');
      clearCart();
      navigate('/orders');
    }, 'Order placed. The shop has been notified.');
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="card space-y-4 p-4">
        {shop.delivery_enabled && (
          <Segmented value={delivery ? 'delivery' : 'pickup'} onChange={setFulfilment}
            options={[{ value: 'pickup', label: 'Pick up', icon: Footprints }, { value: 'delivery', label: 'Delivery', icon: Bike }]} />
        )}
        {delivery
          ? <Field label="Delivery address"><textarea className="input min-h-24" name="address" defaultValue={user.address} maxLength={250} required /></Field>
          : (
            <Field label="Pickup time">
              {!slots.length
                ? <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">{slotsState.loading ? 'Loading pickup times…' : 'No pickup times available right now.'}</p>
                : (
                  <div className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
                    {slots.slice(0, 24).map((s) => <Chip key={s} icon={Clock} active={s === chosen} onClick={() => setSlot(String(s))}>{dateTime(s)}</Chip>)}
                  </div>
                )}
            </Field>
          )}
        <Field label="Payment">
          <Segmented value={payment} onChange={setPayment} options={[
            { value: 'cash', label: `Cash at ${delivery ? 'door' : 'shop'}`, icon: Banknote },
            ...(shop.upi_id ? [{ value: 'upi', label: 'UPI', icon: Wallet }] : []),
          ]} />
        </Field>
        <Field label="Note for the shop (optional)">
          <div className="relative">
            <NotebookPen size={18} className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 text-stone-400" />
            <input className="input pl-11" name="note" maxLength={200} placeholder="e.g. ring the bell twice" />
          </div>
        </Field>
      </div>
      <div className="card space-y-2 p-4 text-sm">
        <p className="font-bold">Bill details</p>
        <p className="flex justify-between text-stone-600"><span>Items total</span><span>{rupees(subtotal)}</span></p>
        {delivery && <p className="flex justify-between text-stone-600"><span>Delivery fee</span><span>{fee ? rupees(fee) : <span className="font-semibold text-brand-700">FREE</span>}</span></p>}
        <p className="flex justify-between border-t border-stone-200 pt-2 text-base font-extrabold"><span>To pay</span><span>{rupees(subtotal + fee)}</span></p>
        {short > 0 && <p className="rounded-lg bg-rose-50 p-2.5 font-semibold text-rose-700">Add {rupees(short)} more to reach the minimum order of {rupees(shop.min_order_paise)}.</p>}
      </div>
      <button className="btn w-full justify-between px-5 text-base" disabled={busy || !shop.is_open || short > 0 || (!delivery && !chosen)}>
        <Busy busy={busy}><span className="text-left leading-tight">{rupees(subtotal + fee)}<span className="block text-xs font-medium text-white/80">TOTAL</span></span><span className="flex items-center gap-1">Place order<ArrowRight size={20} /></span></Busy>
      </button>
    </form>
  );
}

function Cart({ user, setUser }) {
  const cart = useCart();
  const items = Object.values(cart.items);
  const state = useLoad(items.length ? `/shops/${cart.shop.slug}` : null);
  if (!items.length) {
    return (
      <Page title="Cart" back="/">
        <Empty icon={ShoppingCart} title="Your cart is empty" action={<Link to="/" className="btn"><Store size={18} />Browse shops</Link>}>
          Add items from a shop near you.
        </Empty>
      </Page>
    );
  }
  return (
    <Page title="Cart" subtitle={cart.shop.name} back={`/s/${cart.shop.slug}`}
      action={<button className="btn-danger min-h-10 px-3 text-sm" onClick={() => window.confirm('Remove all items?') && clearCart()}><Trash2 size={16} />Clear</button>}>
      <div className="card divide-y divide-stone-100 px-3">
        {items.map((p) => (
          <div key={p.id} className="flex items-center gap-3 py-3">
            <Thumb icon={p.icon} size="h-12 w-12 text-2xl" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm leading-tight font-semibold">{p.name}</h3>
              <p className="text-xs text-stone-500">{p.unit_label}</p>
              <p className="text-sm font-bold">{rupees(lineTotal(p.price_paise, p.qty, p.sold_by))}</p>
            </div>
            {state.data && <Stepper shop={state.data.shop} product={p} />}
          </div>
        ))}
        <Link to={`/s/${cart.shop.slug}`} className="flex items-center gap-2 py-3 text-sm font-semibold text-brand-700"><Plus size={16} />Add more items</Link>
      </div>
      {user === undefined && <Skeleton rows={1} className="h-40" />}
      {user === null && <AuthForm onDone={setUser} />}
      {user && <Loader state={state} skeleton={<Skeleton rows={2} className="h-32" />}>{({ shop }) => <Checkout shop={shop} user={user} />}</Loader>}
    </Page>
  );
}

/* ---------- Orders ---------- */

function Progress({ order }) {
  const steps = order.fulfilment === 'delivery'
    ? [['placed', 'Placed'], ['accepted', 'Packing'], ['ready', 'Packed'], ['out_for_delivery', 'On the way'], ['completed', 'Delivered']]
    : [['placed', 'Placed'], ['accepted', 'Packing'], ['ready', 'Ready'], ['completed', 'Picked up']];
  const at = steps.findIndex(([s]) => s === order.status);
  return (
    <div className="flex items-start gap-1" aria-label={`Order progress: ${STATUS[order.status][0]}`}>
      {steps.map(([s, label], i) => (
        <div key={s} className="flex flex-1 flex-col gap-1">
          <div className={`h-1.5 rounded-full transition-colors duration-500 ${i <= at ? 'bg-brand-600' : 'bg-stone-200'} ${i === at ? 'animate-pulse' : ''}`} />
          <span className={`text-[10px] font-semibold ${i <= at ? 'text-brand-700' : 'text-stone-400'}`}>{label}</span>
        </div>
      ))}
    </div>
  );
}

function OrderCard({ order, reload }) {
  const [busy, run] = useAction();
  const [label, color] = STATUS[order.status];
  const live = !['completed', 'cancelled', 'rejected'].includes(order.status);
  const act = (fn, message) => run(async () => { await fn(); await reload(); }, message);
  const upi = order.payment_method === 'upi' && live && order.payment_status !== 'paid' && order.shop_upi;
  const message = encodeURIComponent([
    `New order ${order.code} at ${order.shop_name}`,
    ...order.items.map((i) => `• ${i.name} ${qtyLabel(i.qty, i.sold_by)}`),
    `Total ${rupees(order.total_paise)} (${order.fulfilment}${order.slot_start ? `, ${dateTime(order.slot_start)}` : ''})`,
  ].join('\n'));
  return (
    <article className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={`/s/${order.shop_slug}`} className="block truncate font-bold">{order.shop_name}</Link>
          <p className="text-xs text-stone-500">#{order.code} · {dateTime(order.created_at)}</p>
        </div>
        <StatusPill status={order.status} label={label} color={color} />
      </div>
      {live && <Progress order={order} />}
      <ul className="space-y-1 text-sm">
        {order.items.map((i) => <li key={i.id} className="flex justify-between gap-2"><span className="text-stone-700">{i.name} <span className="text-stone-500">{qtyLabel(i.qty, i.sold_by)}</span></span><span>{rupees(i.line_total_paise)}</span></li>)}
      </ul>
      <p className="flex items-center justify-between border-t border-stone-100 pt-2 font-bold">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-600">
          {order.payment_method === 'upi' ? <Wallet size={16} /> : <Banknote size={16} />}
          {order.payment_status === 'paid' ? 'Paid' : order.payment_status === 'claimed' ? 'Payment being checked' : order.payment_method === 'upi' ? 'UPI' : 'Cash'}
        </span>
        <span>{rupees(order.total_paise)}</span>
      </p>
      {live && (
        <div className="card-deep flex items-center justify-between gap-3 p-4">
          <div className="text-sm">
            <p className="flex items-center gap-1.5 font-bold">{order.slot_start ? <><Clock size={15} />Pick up {dateTime(order.slot_start)}</> : <><Truck size={15} />Home delivery</>}</p>
            <p className="text-white/70">Tell this code when you collect</p>
          </div>
          <strong className="font-mono text-3xl tracking-[0.2em] text-highlight">{order.pickup_code}</strong>
        </div>
      )}
      {upi && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <a className="btn w-full" href={`upi://pay?pa=${encodeURIComponent(order.shop_upi)}&pn=${encodeURIComponent(order.shop_name)}&am=${(order.total_paise / 100).toFixed(2)}&cu=INR&tn=${order.code}`}><Wallet size={18} />Pay {rupees(order.total_paise)} with UPI app</a>
          <p className="text-xs text-stone-600">UPI ID: <b>{order.shop_upi}</b>. After paying, enter the reference number. The shop confirms it.</p>
          <form className="flex gap-2" onSubmit={(e) => { const body = formData(e); act(() => post(`/customer/orders/${order.id}/paid`, body), 'Sent to shop'); }}>
            <input className="input" name="upi_ref" placeholder="UPI reference no." defaultValue={order.upi_ref || ''} pattern="[A-Za-z0-9]{6,40}" required />
            <button className="btn-soft" disabled={busy}>Send</button>
          </form>
        </div>
      )}
      {live && (
        <div className="flex gap-2">
          {order.shop_whatsapp && <a className="btn-soft min-h-10 flex-1 text-sm" target="_blank" rel="noreferrer" href={`https://wa.me/91${order.shop_whatsapp}?text=${message}`}><MessageCircle size={16} />WhatsApp shop</a>}
          <a className="icon-btn h-10 w-10" href={`tel:+91${order.shop_phone}`} aria-label="Call shop"><Phone size={17} /></a>
          {order.status === 'placed' && <button className="btn-danger min-h-10 text-sm" disabled={busy} onClick={() => window.confirm('Cancel this order?') && act(() => post(`/customer/orders/${order.id}/cancel`), 'Order cancelled')}>Cancel</button>}
        </div>
      )}
    </article>
  );
}

const ORDER_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount', label: 'Highest amount' },
];

function OrderList() {
  const state = useLoad('/customer/orders');
  const { reload } = state;
  const [q, setQ] = useState('');
  const [view, setView] = useState('live');
  const [sort, setSort] = useState('newest');
  useOnOrdersChanged(reload);
  useEffect(() => { const t = setInterval(() => !document.hidden && reload(), 30000); return () => clearInterval(t); }, [reload]);
  const all = state.data?.orders;
  const isLive = (o) => !['completed', 'cancelled', 'rejected'].includes(o.status);
  const shown = useMemo(() => (all || [])
    .filter((o) => (view === 'all' ? true : view === 'live' ? isLive(o) : !isLive(o)))
    .filter((o) => matches(q, o.shop_name, o.code, ...o.items.map((i) => i.name)))
    .sort((a, b) => (sort === 'amount' ? b.total_paise - a.total_paise : sort === 'oldest' ? a.created_at - b.created_at : b.created_at - a.created_at)),
  [all, view, q, sort]);
  return (
    <>
      <Toolbar>
        <SearchBar value={q} onChange={setQ} placeholder="Search shop, item or order no." />
        <SortMenu value={sort} options={ORDER_SORTS} onChange={setSort} title="Sort orders by" />
      </Toolbar>
      <Segmented value={view} onChange={setView} options={[
        { value: 'live', label: 'Active', count: all?.filter(isLive).length },
        { value: 'past', label: 'Past' },
        { value: 'all', label: 'All' },
      ]} />
      <Loader state={state} skeleton={<Skeleton rows={3} className="h-48" />}>{() => (
        <>
          {!shown.length && (
            <Empty icon={ReceiptText} title={q ? 'No matching orders' : view === 'live' ? 'No active orders' : 'No orders yet'}
              action={!q && <Link to="/" className="btn"><Compass size={18} />Browse shops</Link>}>
              {q ? 'Try a different search.' : 'You will hear a sound when your order moves forward.'}
            </Empty>
          )}
          <div className="stagger space-y-3">{shown.map((o) => <OrderCard key={o.id} order={o} reload={reload} />)}</div>
        </>
      )}</Loader>
    </>
  );
}

function Orders({ user, setUser }) {
  return (
    <Page title="My orders">
      {user === undefined && <Skeleton rows={2} className="h-40" />}
      {user === null && <AuthForm onDone={setUser} />}
      {user && <OrderList />}
    </Page>
  );
}

/* ---------- Account ---------- */

function Account({ user, setUser }) {
  const [busy, run] = useAction();
  return (
    <Page title="Account" back="/">
      {user === undefined && <Skeleton rows={2} className="h-40" />}
      {user === null && <AuthForm onDone={setUser} />}
      {user && (
        <>
          <section className="card flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-300 text-xl font-extrabold text-stone-900 dark:text-stone-50">{initials(user.name) || <UserRound />}</span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{user.name}</p>
              <p className="text-sm text-stone-500">+91 {user.phone}</p>
            </div>
          </section>
          <form className="card space-y-4 p-5" onSubmit={(e) => { const body = formData(e); run(async () => setUser((await patch('/customer/me', body)).user), 'Saved'); }}>
            <SectionTitle icon={User}>Your details</SectionTitle>
            <Field label="Name"><input className="input" name="name" defaultValue={user.name} required minLength={2} autoComplete="name" /></Field>
            <Field label="Delivery address"><textarea className="input min-h-24" name="address" defaultValue={user.address} maxLength={250} autoComplete="street-address" /></Field>
            <button className="btn w-full" disabled={busy}><Busy busy={busy}>Save details</Busy></button>
          </form>
          <AlertSettings what="order updates (accepted, ready, on the way)" />
        </>
      )}
      <ThemeSwitch />
      {user && (
        <>
          <PasswordForm path="/customer/password" />
          <button className="btn-danger w-full" onClick={() => run(async () => { await post('/customer/logout'); clearCart(); setUser(null); }, 'Signed out')}><LogOut size={18} />Sign out</button>
        </>
      )}
      <div className="card divide-y divide-stone-100">
        <Link to="/seller" className="flex items-center gap-3 p-4">
          <Store size={20} className="text-stone-500" />
          <span className="flex-1"><b className="block text-sm">Shop owner?</b><span className="text-xs text-stone-500">Open the seller portal</span></span>
          <ChevronRight size={18} className="text-stone-300" />
        </Link>
        <Link to="/staff" className="flex items-center gap-3 p-4">
          <HardHat size={20} className="text-stone-500" />
          <span className="flex-1"><b className="block text-sm">Shop worker?</b><span className="text-xs text-stone-500">See the orders to pack</span></span>
          <ChevronRight size={18} className="text-stone-300" />
        </Link>
      </div>
    </Page>
  );
}

/* ---------- App ---------- */

const UPDATES = {
  accepted: ['Order accepted', (o) => `${o.shop_name} is packing order #${o.code}`, 'good'],
  ready: ['Your order is ready', (o) => (o.fulfilment === 'pickup' ? `Pick it up at ${o.shop_name}. Code ${o.pickup_code}` : `${o.shop_name} has packed order #${o.code}`), 'good'],
  out_for_delivery: ['On the way', (o) => `Order #${o.code} from ${o.shop_name} is out for delivery`, 'good'],
  completed: ['Order completed', (o) => `Thank you for shopping at ${o.shop_name}`, 'info'],
  rejected: ['Order not accepted', (o) => `${o.shop_name} could not take order #${o.code}`, 'bad'],
  cancelled: ['Order cancelled', (o) => `Order #${o.code} was cancelled`, 'bad'],
};

export default function CustomerApp() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const cart = useCart();
  const favorites = useFavoriteStore(user);
  const check = useCallback(() => {
    api('/customer/me').then((d) => setUser(d.user), (e) => { setUser(null); if (e.status !== 401) toast(e.message, true); });
  }, []);
  useEffect(check, [check]);

  // Order alerts: sound + notification whenever one of my orders moves forward.
  useOrderWatcher('/customer/orders', (changes) => {
    for (const { type, order } of changes) {
      if (type === 'status' && UPDATES[order.status]) {
        const [title, body, kind] = UPDATES[order.status];
        alertUser({ title, body: body(order), kind, tag: `order-${order.id}` });
        toast(title, kind === 'bad');
      } else if (type === 'payment' && order.payment_status === 'paid') {
        alertUser({ title: 'Payment confirmed', body: `${order.shop_name} received your payment`, kind: 'good', tag: `order-${order.id}` });
        toast('Payment confirmed by the shop');
      }
    }
  }, { enabled: !!user });

  const auth = { user, setUser };
  return (
    <Favorites.Provider value={favorites}>
      <Routes>
        <Route index element={<Home user={user} />} />
        <Route path="pinned" element={<PinnedPage user={user} />} />
        <Route path="s/:slug" element={<Shop />} />
        <Route path="cart" element={<Cart {...auth} />} />
        <Route path="orders" element={<Orders {...auth} />} />
        <Route path="account" element={<Account {...auth} />} />
        <Route path="*" element={<Page title="Not found" back="/"><Empty icon={Compass} title="Page not found" action={<Link to="/" className="btn">Go to shops</Link>}>That page does not exist.</Empty></Page>} />
      </Routes>
      <CartBar />
      <BottomNav items={[
        { to: '/', label: 'Home', icon: Store, end: true },
        { to: '/pinned', label: 'Pinned', icon: Pin },
        { to: '/orders', label: 'Orders', icon: ReceiptText },
        { to: '/cart', label: 'Cart', icon: ShoppingCart, badge: Object.keys(cart.items).length },
      ]} />
    </Favorites.Provider>
  );
}
