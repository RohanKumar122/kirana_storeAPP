import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowLeft, ArrowUpDown, Ban, Bell, BellOff, Bike, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck,
  Eye, EyeOff, Hourglass, Inbox, KeyRound, Loader2, Monitor, Moon, PackageCheck, PackageOpen, Palette, Search,
  Sun, Volume2, X,
} from 'lucide-react';
import { useTheme } from '../lib/theme.js';
import { askNotifyPermission, chime, notifyPermission, setSound, soundOn } from '../lib/notify.js';

/* ---------- Brand ---------- */

export function Logo({ size = 40, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#1c7f37" />
      <path d="M12 23l4-9h32l4 9z" fill="#ffffff" />
      <path d="M12 23h10a5 5 0 0 1-10 0zm10 0h10a5 5 0 0 1-10 0zm10 0h10a5 5 0 0 1-10 0zm10 0h10a5 5 0 0 1-10 0z" fill="#fbd24c" />
      <path d="M20 33h24l-2.2 17.2a3 3 0 0 1-3 2.8H25.2a3 3 0 0 1-3-2.8z" fill="#fbd24c" />
      <path d="M26 37v-2.5a6 6 0 0 1 12 0V37" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <path d="M27.5 44.5l3 3 6-6" fill="none" stroke="#14361f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- Layout ---------- */

export function Page({ title, subtitle, action, back, children }) {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-[env(safe-area-inset-top)] pb-36">
      {title && (
        <header className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between gap-3 bg-canvas/95 px-4 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            {back && <Link to={back} aria-label="Back" className="icon-btn h-10 w-10 border-transparent bg-transparent"><ArrowLeft size={22} /></Link>}
            <div className="min-w-0">
              <h1 className="truncate text-[22px] font-extrabold tracking-tight">{title}</h1>
              {subtitle && <p className="truncate text-sm text-stone-500">{subtitle}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      <div className="space-y-3">{children}</div>
    </main>
  );
}

export function BottomNav({ items }) {
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="card-raised mx-auto flex max-w-xl p-1.5">
        {items.map(({ to, label, icon: Icon, badge, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold transition-colors ${isActive ? 'bg-brand-50 text-brand-700' : 'text-stone-500 hover:text-stone-800'}`}>
            {({ isActive }) => (
              <>
                <Icon size={22} strokeWidth={isActive ? 2.4 : 1.9} />
                <span className={isActive ? 'font-bold' : ''}>{label}</span>
                {!!badge && (
                  <span key={badge} className="absolute top-1 left-1/2 ml-2 min-w-5 animate-pop rounded-full bg-rose-600 px-1.5 text-center text-[11px] leading-5 font-bold text-white ring-2 ring-surface">
                    {badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/* ---------- Form pieces ---------- */

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-semibold text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function Toggle({ label, checked, onChange, disabled }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1">
      <span className="font-semibold">{label}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-stone-300 transition-colors after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-cta peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-300 peer-disabled:opacity-40" />
    </label>
  );
}

export const Chip = ({ active, icon: Icon, children, className = '', ...props }) => (
  <button type="button" aria-pressed={!!active} {...props}
    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition active:scale-95 ${active
      ? 'border-brand-600 bg-brand-50 text-brand-800'
      : 'border-stone-200 bg-surface text-stone-700 hover:bg-stone-50'} ${className}`}>
    {Icon && <Icon size={15} />}{children}
  </button>
);

export const ChipRow = ({ children }) => (
  <div className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">{children}</div>
);

// Two to four options in one control, with a sliding white thumb.
export function Segmented({ options, value, onChange }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="relative flex rounded-xl bg-stone-200/70 p-1" role="tablist">
      <span className="absolute top-1 bottom-1 rounded-lg bg-surface shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ left: `calc(${(100 / options.length) * index}% + 4px)`, width: `calc(${100 / options.length}% - 8px)` }} />
      {options.map(({ value: v, label, icon: Icon, count }) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} onClick={() => onChange(v)}
          className={`relative z-[1] flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${v === value ? 'text-stone-900' : 'text-stone-500'}`}>
          {Icon && <Icon size={16} />}{label}
          {count !== undefined && <span className={`rounded-full px-1.5 text-xs font-bold ${v === value ? 'bg-brand-600 text-white' : 'bg-stone-300/70 text-stone-600'}`}>{count}</span>}
        </button>
      ))}
    </div>
  );
}

// Search with an optional rotating hint ("Search for atta", "Search for dal"...).
export function SearchBar({ value, onChange, placeholder = 'Search', hints, autoFocus, className = '' }) {
  const [focused, setFocused] = useState(false);
  const [hint, setHint] = useState(0);
  useEffect(() => {
    if (!hints?.length || value || focused) return undefined;
    const t = setInterval(() => setHint((h) => (h + 1) % hints.length), 2600);
    return () => clearInterval(t);
  }, [hints, value, focused]);
  const showHint = hints?.length && !value;
  return (
    <div className={`relative flex-1 ${className}`}>
      <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 z-[1] -translate-y-1/2 text-stone-500" />
      <input className="input h-12 rounded-xl pr-10 pl-11 [&::-webkit-search-cancel-button]:hidden" type="search" maxLength={60}
        value={value} autoFocus={autoFocus} placeholder={showHint ? '' : placeholder} aria-label={placeholder}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={(e) => onChange(e.target.value)} />
      {showHint && (
        <span className="pointer-events-none absolute inset-y-0 left-11 flex items-center overflow-hidden text-base text-stone-500">
          {placeholder}&nbsp;<span key={hint} className="animate-hint font-semibold text-stone-700">“{hints[hint]}”</span>
        </span>
      )}
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')}
          className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-stone-500 hover:bg-stone-100">
          <X size={18} />
        </button>
      )}
    </div>
  );
}

// "Sort" button that opens a sheet of choices (radio list). A dot shows when it is not the default.
export function SortMenu({ value, options, onChange, title = 'Sort by' }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) || options[0];
  const changed = value !== options[0].value;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={`relative inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition active:scale-95 ${changed ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-stone-200 bg-surface text-stone-700'}`}>
        <ArrowUpDown size={17} />
        <span className="hidden sm:inline">{changed ? current.label : 'Sort'}</span>
        <span className="sm:hidden">Sort</span>
        {changed && <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-surface bg-brand-600" />}
      </button>
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <div role="radiogroup" className="-mx-2">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <button key={o.value} type="button" role="radio" aria-checked={on}
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-3.5 text-left transition ${on ? 'bg-brand-50' : 'hover:bg-stone-50'}`}>
                  <span className={`font-semibold ${on ? 'text-brand-800' : ''}`}>{o.label}</span>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-300'}`}>
                    {on && <Check size={12} strokeWidth={3.5} />}
                  </span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </>
  );
}

export const Toolbar = ({ children }) => <div className="flex items-stretch gap-2">{children}</div>;

export function useDebounced(value, ms = 300) {
  const [out, setOut] = useState(value);
  useEffect(() => { const t = setTimeout(() => setOut(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return out;
}

// Case-insensitive match of a search term against several fields.
export const matches = (term, ...fields) => {
  const t = term.trim().toLowerCase();
  return !t || fields.some((f) => String(f ?? '').toLowerCase().includes(t));
};

// Press and hold (or right-click). Ordinary taps still work; a long press does not also open the link.
export function useLongPress(onLongPress, ms = 450) {
  const handler = useRef(onLongPress);
  handler.current = onLongPress;
  const timer = useRef(null);
  const start = useRef(null);
  const fired = useRef(false);
  const cancel = () => { clearTimeout(timer.current); start.current = null; };
  const fire = () => { fired.current = true; navigator.vibrate?.(25); handler.current(); };
  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clearTimeout(timer.current);
      timer.current = setTimeout(fire, ms);
    },
    onPointerMove: (e) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e) => {
      e.preventDefault();
      if (!fired.current) { cancel(); fire(); }
    },
    onClickCapture: (e) => {
      if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; }
    },
  };
}

/* ---------- Feedback ---------- */

export const Spinner = () => <Loader2 className="mx-auto my-10 animate-spin text-brand-600" size={28} aria-label="Loading" />;

export function Skeleton({ rows = 4, className = 'h-20' }) {
  return (
    <div className="space-y-3" aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, i) => <div key={i} className={`skeleton rounded-2xl ${className}`} />)}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="card animate-fade-up px-6 py-10 text-center">
      <div className="tile mx-auto mb-3 flex h-16 w-16 items-center justify-center text-stone-500">
        {typeof Icon === 'string' ? <span className="text-3xl">{Icon}</span> : <Icon size={28} />}
      </div>
      {title && <p className="font-bold text-stone-800">{title}</p>}
      <div className="mt-0.5 text-sm text-stone-500">{children}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loader({ state, children, skeleton }) {
  if (state.data) return children(state.data);
  if (state.error) return <Empty icon={CircleAlert} title="Something went wrong">{state.error.message}</Empty>;
  return skeleton ?? <Skeleton />;
}

export function Pager({ page, more, onPage }) {
  if (page <= 1 && !more) return null;
  const go = (p) => { onPage(p); window.scrollTo({ top: 0 }); };
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <button className="btn-soft" disabled={page === 1} onClick={() => go(page - 1)}><ChevronLeft size={18} />Previous</button>
      <span className="text-sm font-semibold text-stone-500">Page {page}</span>
      <button className="btn-soft" disabled={!more} onClick={() => go(page + 1)}>Next<ChevronRight size={18} /></button>
    </div>
  );
}

export function Sheet({ title, onClose, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, []);
  return (
    <div className="fixed inset-0 z-30 flex animate-fade-in items-end justify-center bg-ink/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg animate-sheet overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-stone-300 sm:hidden" />
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn h-9 w-9 rounded-full border-transparent bg-stone-100"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// A list of actions in a bottom sheet (shown on long press).
export function ActionSheet({ title, subtitle, actions, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {subtitle && <p className="-mt-2 mb-3 text-sm text-stone-500">{subtitle}</p>}
      <div className="-mx-2">
        {actions.map(({ label, icon: Icon, onClick, danger, hint }) => (
          <button key={label} type="button" onClick={() => { onClose(); onClick(); }}
            className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-stone-50 ${danger ? 'text-rose-700' : ''}`}>
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${danger ? 'bg-rose-50' : 'bg-stone-100'}`}><Icon size={19} /></span>
            <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-xs text-stone-500">{hint}</span>}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

let show = () => {};
export const toast = (message, bad = false) => show({ message, bad, at: Date.now() });

export function Toaster() {
  const [item, setItem] = useState(null);
  useEffect(() => { show = setItem; }, []);
  useEffect(() => {
    if (!item) return undefined;
    const timer = setTimeout(() => setItem(null), 3500);
    return () => clearTimeout(timer);
  }, [item]);
  if (!item) return null;
  const Icon = item.bad ? CircleAlert : CircleCheck;
  return (
    <div role="status" key={item.at}
      className={`fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md animate-toast items-center gap-3 rounded-2xl px-4 py-3 font-semibold text-white shadow-xl ${item.bad ? 'bg-rose-600' : 'bg-ink'}`}>
      <Icon size={20} className={`shrink-0 ${item.bad ? '' : 'text-brand-300 dark:text-brand-600'}`} />
      {item.message}
    </div>
  );
}

/* ---------- Data display ---------- */

const STATUS_ICONS = {
  placed: Hourglass, accepted: PackageOpen, ready: PackageCheck, out_for_delivery: Bike,
  completed: CircleCheck, cancelled: Ban, rejected: Ban,
};

export function StatusPill({ status, label, color }) {
  const Icon = STATUS_ICONS[status] || Hourglass;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${color}`}>
      <Icon size={13} />{label}
    </span>
  );
}

export const Badge = ({ tone = 'stone', icon: Icon, children }) => {
  const tones = {
    stone: 'bg-stone-100 text-stone-600',
    brand: 'bg-brand-50 text-brand-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-800',
    rose: 'bg-rose-50 text-rose-700',
    violet: 'bg-violet-50 text-violet-700',
    sky: 'bg-sky-50 text-sky-700',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {Icon && <Icon size={12} />}{children}
    </span>
  );
};

export function Thumb({ image, icon, size = 'h-14 w-14 text-3xl' }) {
  const [broken, setBroken] = useState(null); // falls back to the emoji if the photo fails to load
  return image && broken !== image
    ? <img src={image} alt="" loading="lazy" onError={() => setBroken(image)} className={`${size} shrink-0 rounded-xl bg-surface-2 object-cover`} />
    : <span className={`${size} tile flex shrink-0 items-center justify-center rounded-xl`}>{icon}</span>;
}

/* ---------- Actions ---------- */

// Runs an async action once at a time and reports errors.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (action, success) => {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      if (success) toast(success);
      return true;
    } catch (e) {
      toast(e.message, true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}

export const formData = (event) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};

export const Busy = ({ busy, children }) => (busy ? <><Loader2 size={18} className="animate-spin" />Please wait…</> : children);

export function IconInput({ icon: Icon, ...props }) {
  return (
    <div className="relative">
      <Icon size={18} className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 text-stone-400" />
      <input className="input pl-11" {...props} />
    </div>
  );
}

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input className="input pr-12" type={visible ? 'text' : 'password'} {...props} />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-stone-400 transition hover:bg-stone-100 hover:text-stone-700">
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function SectionTitle({ icon: Icon, children, action }) {
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <h2 className="flex items-center gap-2 text-[17px] font-extrabold tracking-tight">
        {Icon && <Icon size={18} className="text-brand-600" />}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PasswordForm({ path, onDone, title = 'Change password' }) {
  const [busy, run] = useAction();
  const submit = (e) => {
    const form = e.currentTarget;
    const body = formData(e);
    run(async () => {
      const res = await fetch(`/api${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kirana' }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      form.reset();
      await onDone?.();
    }, 'Password changed');
  };
  return (
    <form onSubmit={submit} className="card space-y-4 p-5">
      <SectionTitle icon={KeyRound}>{title}</SectionTitle>
      <Field label="Current password"><PasswordInput name="current" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 8 characters"><PasswordInput name="next" autoComplete="new-password" minLength={8} required /></Field>
      <button className="btn w-full" disabled={busy}><Busy busy={busy}>Save new password</Busy></button>
    </form>
  );
}

// Centered sign-in screen with the logo on top.
export function AuthCard({ title, subtitle, children }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6 flex animate-fade-up flex-col items-center text-center">
        <Logo size={64} />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-stone-500">{subtitle}</p>}
      </div>
      <div className="animate-fade-up">{children}</div>
    </main>
  );
}

// System / Light / Dark. "System" follows the phone or computer setting.
export function ThemeSwitch() {
  const [pref, setPref] = useTheme();
  return (
    <div className="card space-y-3 p-5">
      <SectionTitle icon={Palette}>Appearance</SectionTitle>
      <Segmented value={pref} onChange={setPref} options={[
        { value: 'system', label: 'System', icon: Monitor },
        { value: 'light', label: 'Light', icon: Sun },
        { value: 'dark', label: 'Dark', icon: Moon },
      ]} />
    </div>
  );
}

// Sound on/off and system notification permission for order alerts.
export function AlertSettings({ what = 'order updates' }) {
  const [sound, setSoundState] = useState(soundOn);
  const [perm, setPerm] = useState(notifyPermission);
  const toggleSound = (on) => { setSound(on); setSoundState(on); if (on) chime('good'); };
  const allow = async () => {
    const result = await askNotifyPermission();
    setPerm(result);
    if (result === 'granted') { chime('good'); toast('Notifications are on'); }
  };
  return (
    <div className="card space-y-3 p-5">
      <SectionTitle icon={Bell}>Alerts</SectionTitle>
      <p className="-mt-1 text-sm text-stone-500">Get a sound and a phone notification for {what}.</p>
      <Toggle label={<span className="flex items-center gap-2"><Volume2 size={18} className="text-stone-500" />Play sound</span>} checked={sound} onChange={toggleSound} />
      <div className="flex items-center justify-between gap-3 py-1">
        <span className="flex items-center gap-2 font-semibold">{perm === 'granted' ? <Bell size={18} className="text-stone-500" /> : <BellOff size={18} className="text-stone-500" />}Phone notifications</span>
        {perm === 'granted' && <Badge tone="green" icon={Check}>On</Badge>}
        {perm === 'default' && <button type="button" className="btn-outline" onClick={allow}>Allow</button>}
        {perm === 'denied' && <span className="text-right text-xs text-stone-500">Blocked. Allow in browser settings.</span>}
        {perm === 'unsupported' && <span className="text-xs text-stone-500">Not supported here</span>}
      </div>
      <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => chime('new')}>Play a test sound</button>
    </div>
  );
}
