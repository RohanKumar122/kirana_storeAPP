import { useState } from 'react';
import { Camera, Clock, Crown, LogOut, MapPin, Phone, Save, Store, Truck, Wallet } from 'lucide-react';
import { patch, post } from '../../lib/api.js';
import { dateTime, day, fromPaise, shrinkImage, toPaise } from '../../lib/format.js';
import { AlertSettings, Busy, Field, Page, PasswordForm, SectionTitle, ThemeSwitch, Thumb, Toggle, formData, toast, useAction } from '../../components/ui.jsx';
import Poster from '../../components/Poster.jsx';
import Workers from './Workers.jsx';

function Photo({ kind, label, url, icon, reload }) {
  const [busy, run] = useAction();
  return (
    <label className="group flex flex-1 cursor-pointer flex-col items-center gap-2 text-sm font-semibold">
      <span className="relative">
        <Thumb image={url} icon={icon} size="h-24 w-24 text-4xl" />
        <span className="absolute -right-1 -bottom-1 flex h-9 w-9 items-center justify-center rounded-full bg-cta text-white shadow-lg ring-2 ring-surface transition group-hover:scale-110">
          <Camera size={16} className={busy ? 'animate-pulse' : ''} />
        </span>
      </span>
      <span className="text-stone-600">{busy ? 'Uploading…' : label}</span>
      <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
        const file = e.target.files[0];
        if (file) run(async () => { await post('/seller/photo', { kind, data: await shrinkImage(file) }); await reload(); }, 'Photo saved');
        e.target.value = '';
      }} />
    </label>
  );
}

export default function ShopSettings({ me, reload }) {
  const { shop, user, features } = me;
  const [delivery, setDelivery] = useState(!!shop.delivery_enabled);
  const [busy, run] = useAction();
  const can = (f) => features.includes(f);
  const expired = user.plan_expires_at && user.plan_expires_at < Date.now();

  const save = (e) => {
    const f = formData(e);
    run(async () => {
      await patch('/seller/shop', {
        name: f.name, owner_name: f.owner_name, tagline: f.tagline, address: f.address, area: f.area, city: f.city,
        pincode: f.pincode, phone: f.phone, whatsapp: f.whatsapp, open_time: f.open_time, close_time: f.close_time,
        slot_minutes: Number(f.slot_minutes), orders_per_slot: Number(f.orders_per_slot),
        min_order_paise: toPaise(f.min_order),
        ...(can('upi_payment') ? { upi_id: f.upi_id } : {}),
        ...(can('delivery') ? { delivery_enabled: delivery, delivery_fee_paise: toPaise(f.fee), free_delivery_above_paise: toPaise(f.free) } : {}),
      });
      await reload();
    }, 'Shop updated');
  };
  const input = (name, label, props = {}, value = shop[name]) => (
    <Field label={label}><input className="input" name={name} defaultValue={value ?? ''} {...props} /></Field>
  );

  return (
    <Page title="My shop" subtitle={shop.name}>
      <section className="card-deep flex animate-fade-up items-center gap-4 p-5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-100 text-accent-800"><Crown size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-widest text-white/75 uppercase">Your plan</p>
          <p className="text-xl font-black">{user.plan || 'No'} plan</p>
          {user.plan_expires_at && <p className="text-sm text-white/75">{expired ? 'Ended' : 'Renews'} {day(user.plan_expires_at)}</p>}
        </div>
      </section>
      {expired && <p className="rounded-2xl bg-amber-100/90 p-3 text-sm font-semibold text-amber-900">Your plan ended on {dateTime(user.plan_expires_at)}. Please contact the administrator.</p>}

      <div className="card flex gap-3 p-5">
        <Photo kind="owner" label="Your photo" url={shop.owner_photo} icon="🧑‍💼" reload={reload} />
        <Photo kind="shop" label="Shop photo" url={shop.shop_photo} icon="🏪" reload={reload} />
      </div>

      <form onSubmit={save} className="space-y-3">
        <div className="card space-y-4 p-5">
          <SectionTitle icon={Store}>Shop details</SectionTitle>
          {input('name', 'Shop name', { required: true, maxLength: 100 })}
          {input('owner_name', 'Your name', { required: true, maxLength: 80 }, user.name)}
          {input('tagline', 'Short line about your shop', { maxLength: 140, placeholder: 'Fresh groceries since 1998' })}
        </div>
        <div className="card space-y-4 p-5">
          <SectionTitle icon={MapPin}>Address</SectionTitle>
          {input('address', 'Street address', { maxLength: 250 })}
          <div className="grid grid-cols-3 gap-2">{input('area', 'Area')}{input('city', 'City')}{input('pincode', 'Pincode', { inputMode: 'numeric', pattern: '[0-9]{6}', maxLength: 6 })}</div>
        </div>
        <div className="card space-y-4 p-5">
          <SectionTitle icon={Phone}>Contact & payment</SectionTitle>
          <div className="grid grid-cols-2 gap-2">{input('phone', 'Phone', { required: true, maxLength: 10, inputMode: 'numeric' })}{input('whatsapp', 'WhatsApp', { maxLength: 10, inputMode: 'numeric' })}</div>
          {can('upi_payment') && (
            <Field label="UPI ID" hint="Customers pay you directly">
              <div className="relative">
                <Wallet size={18} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-400" />
                <input className="input pl-11" name="upi_id" defaultValue={shop.upi_id ?? ''} placeholder="name@bank" />
              </div>
            </Field>
          )}
        </div>
        <div className="card space-y-4 p-5">
          <SectionTitle icon={Clock}>Timings & pickup</SectionTitle>
          <div className="grid grid-cols-2 gap-2">{input('open_time', 'Opens', { type: 'time', required: true })}{input('close_time', 'Closes', { type: 'time', required: true })}</div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Pickup slot"><select className="input" name="slot_minutes" defaultValue={shop.slot_minutes}>{[15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
            {input('orders_per_slot', 'Orders per slot', { type: 'number', min: 1, max: 100, required: true })}
          </div>
          {input('min_order', 'Minimum order (₹)', { type: 'number', min: 0 }, fromPaise(shop.min_order_paise))}
        </div>
        <div className="card space-y-4 p-5">
          <SectionTitle icon={Truck}>Home delivery</SectionTitle>
          <Toggle label={can('delivery') ? 'Offer home delivery' : 'Home delivery (not in your plan)'} checked={delivery} disabled={!can('delivery')} onChange={(v) => { setDelivery(v); toast('Press Save to apply'); }} />
          {delivery && can('delivery') && (
            <div className="grid animate-fade-up grid-cols-2 gap-2">
              {input('fee', 'Delivery fee (₹)', { type: 'number', min: 0 }, fromPaise(shop.delivery_fee_paise))}
              {input('free', 'Free above (₹)', { type: 'number', min: 0 }, fromPaise(shop.free_delivery_above_paise))}
            </div>
          )}
        </div>
        <button className="btn sticky bottom-28 z-10 w-full shadow-2xl" disabled={busy}><Busy busy={busy}><Save size={18} />Save shop details</Busy></button>
      </form>
      <Workers allowed={can('staff_access')} />
      <AlertSettings what="new orders and UPI payments" />
      {can('qr_poster') && <Poster shop={shop} />}
      <ThemeSwitch />
      <PasswordForm path="/seller/password" />
      <button className="btn-danger w-full" onClick={() => run(async () => { await post('/seller/logout'); window.location.assign('/seller'); })}><LogOut size={18} />Sign out</button>
    </Page>
  );
}
