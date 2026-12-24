// Shop workers: the seller adds people who can sign in at /staff and pack orders.
// Only shown when the superadmin has switched on "Worker access" (staff_access) for this seller.
import { useState } from 'react';
import { HardHat, KeyRound, Lock, Plus, Power, Trash2, UserPlus, Users } from 'lucide-react';
import { api, patch, post, useLoad } from '../../lib/api.js';
import { day } from '../../lib/format.js';
import {
  ActionSheet, Badge, Busy, Empty, Field, Loader, PasswordInput, SectionTitle, Sheet, Skeleton, formData, toast, useAction,
} from '../../components/ui.jsx';

function AddWorker({ onClose, onDone }) {
  const [busy, run] = useAction();
  const submit = (e) => {
    const body = formData(e);
    run(async () => { await post('/seller/staff', body); onDone(); onClose(); }, 'Worker added');
  };
  return (
    <Sheet title="Add a worker" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name"><input className="input" name="name" minLength={2} maxLength={80} required autoFocus /></Field>
        <Field label="Mobile number" hint="They sign in with this number">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-4 z-[1] -translate-y-1/2 font-semibold text-stone-500">+91</span>
            <input className="input pl-14" name="phone" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required />
          </div>
        </Field>
        <Field label="Password" hint="At least 8 characters. Share it with the worker.">
          <PasswordInput name="password" minLength={8} autoComplete="new-password" required />
        </Field>
        <button className="btn w-full" disabled={busy}><Busy busy={busy}><UserPlus size={18} />Add worker</Busy></button>
      </form>
    </Sheet>
  );
}

function ResetPassword({ worker, onClose }) {
  const [busy, run] = useAction();
  const submit = (e) => {
    const { password } = formData(e);
    run(async () => { await patch(`/seller/staff/${worker.id}`, { password }); onClose(); }, 'Password changed. The worker is signed out.');
  };
  return (
    <Sheet title={`New password for ${worker.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" hint="At least 8 characters"><PasswordInput name="password" minLength={8} autoComplete="new-password" required autoFocus /></Field>
        <button className="btn w-full" disabled={busy}><Busy busy={busy}><KeyRound size={18} />Save password</Busy></button>
      </form>
    </Sheet>
  );
}

export default function Workers({ allowed }) {
  const state = useLoad(allowed ? '/seller/staff' : null);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(null);
  const [resetting, setResetting] = useState(null);

  if (!allowed) {
    return (
      <section className="card space-y-2 p-5">
        <SectionTitle icon={HardHat}>Workers</SectionTitle>
        <p className="flex gap-2 text-sm text-stone-500"><Lock size={16} className="mt-0.5 shrink-0" />Let your shop workers see and pack orders from their own phone. Ask the administrator to turn on <b>Worker access</b> for your shop.</p>
      </section>
    );
  }

  const act = async (fn, message) => {
    try { await fn(); toast(message); state.reload(); } catch (e) { toast(e.message, true); }
  };
  return (
    <section className="card space-y-3 p-5">
      <SectionTitle icon={HardHat} action={<button type="button" className="btn-outline" onClick={() => setAdding(true)}><Plus size={16} />Add</button>}>Workers</SectionTitle>
      <p className="-mt-1 text-sm text-stone-500">Workers sign in at <b>{window.location.host}/staff</b>. They see only the items to pack, not prices or customer phone numbers.</p>
      <Loader state={state} skeleton={<Skeleton rows={2} className="h-14" />}>{({ staff }) => (
        <>
          {!staff.length && <Empty icon={Users} title="No workers yet">Add a worker so they can pack orders.</Empty>}
          <ul className="divide-y divide-stone-100">
            {staff.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => setMenu(w)} className="flex w-full cursor-pointer items-center gap-3 py-3 text-left">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${w.status === 'active' ? 'bg-brand-100 text-brand-800' : 'bg-stone-200 text-stone-500'}`}>
                    {w.name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{w.name}</span>
                    <span className="block text-xs text-stone-500">+91 {w.phone} · added {day(w.created_at)}</span>
                  </span>
                  <Badge tone={w.status === 'active' ? 'green' : 'stone'}>{w.status === 'active' ? 'Active' : 'Off'}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}</Loader>
      {adding && <AddWorker onClose={() => setAdding(false)} onDone={state.reload} />}
      {resetting && <ResetPassword worker={resetting} onClose={() => setResetting(null)} />}
      {menu && (
        <ActionSheet title={menu.name} subtitle={`+91 ${menu.phone}`} onClose={() => setMenu(null)} actions={[
          menu.status === 'active'
            ? { label: 'Turn off access', icon: Power, hint: 'Signs them out; you can turn it back on', onClick: () => act(() => patch(`/seller/staff/${menu.id}`, { status: 'disabled' }), 'Access turned off') }
            : { label: 'Turn on access', icon: Power, onClick: () => act(() => patch(`/seller/staff/${menu.id}`, { status: 'active' }), 'Access turned on') },
          { label: 'Change password', icon: KeyRound, onClick: () => setResetting(menu) },
          { label: 'Remove worker', icon: Trash2, danger: true, onClick: () => window.confirm(`Remove ${menu.name}?`) && act(() => api(`/seller/staff/${menu.id}`, { method: 'DELETE' }), 'Worker removed') },
        ]} />
      )}
    </section>
  );
}
