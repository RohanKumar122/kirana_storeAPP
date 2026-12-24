import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EyeOff, LayoutGrid, Package, Plus, Save, Trash2, TriangleAlert } from 'lucide-react';
import { api, patch, useLoad } from '../../lib/api.js';
import { fromPaise, rupees } from '../../lib/format.js';
import {
  Badge, Busy, Chip, ChipRow, Empty, Loader, Page, Pager, SearchBar, Sheet, Skeleton, SortMenu, Thumb, Toggle,
  Toolbar, formData, useAction, useDebounced,
} from '../../components/ui.jsx';
import { StockFields, listingFrom } from './ListingFields.jsx';

function EditSheet({ product, onClose, reload }) {
  const [busy, run] = useAction();
  const act = (fn, message) => run(async () => { await fn(); await reload(); onClose(); }, message);
  return (
    <Sheet title={product.name} onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <Thumb image={product.image} icon={product.icon} size="h-16 w-16 text-3xl" />
        <p className="text-sm text-stone-500">{[product.brand, product.unit_label].filter(Boolean).join(' · ')}</p>
      </div>
      <form className="space-y-4" onSubmit={(e) => { const f = formData(e); act(() => patch(`/seller/products/${product.id}`, listingFrom(f, product.sold_by)), 'Saved'); }}>
        <StockFields soldBy={product.sold_by} defaults={{
          price: fromPaise(product.price_paise), mrp: fromPaise(product.mrp_paise),
          stock: product.sold_by === 'weight' ? product.stock_qty / 1000 : product.stock_qty, track: !!product.track_stock,
        }} />
        <button className="btn w-full" disabled={busy}><Busy busy={busy}><Save size={18} />Save changes</Busy></button>
        <button type="button" className="btn-danger w-full" disabled={busy}
          onClick={() => window.confirm('Remove this product from your shop?') && act(() => api(`/seller/products/${product.id}`, { method: 'DELETE' }), 'Removed')}>
          <Trash2 size={18} />Remove from my shop
        </button>
      </form>
    </Sheet>
  );
}

const SORTS = [
  { value: 'name', label: 'Name A–Z' },
  { value: 'newest', label: 'Recently added' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
  { value: 'stock_low', label: 'Stock: lowest first' },
];
const FILTERS = [
  { value: 'all', label: 'All', icon: LayoutGrid },
  { value: 'low', label: 'Low stock', icon: TriangleAlert },
  { value: 'off', label: 'Hidden', icon: EyeOff },
];

export default function Products() {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const term = useDebounced(q);
  const state = useLoad(`/seller/products?filter=${filter}&sort=${sort}&page=${page}&q=${encodeURIComponent(term)}`);
  const { reload } = state;
  const [, run] = useAction();
  const reset = (fn) => (v) => { fn(v); setPage(1); };

  return (
    <Page title="My products" subtitle={state.data ? `${state.data.total} products listed` : ' '}
      action={<Link to="/seller/add" className="btn min-h-11 px-4"><Plus size={18} />Add</Link>}>
      <Toolbar>
        <SearchBar value={q} onChange={reset(setQ)} placeholder="Name, brand or barcode" />
        <SortMenu value={sort} options={SORTS} onChange={reset(setSort)} label="Sort products" />
      </Toolbar>
      <ChipRow>
        {FILTERS.map((f) => <Chip key={f.value} icon={f.icon} active={filter === f.value} onClick={() => reset(setFilter)(f.value)}>{f.label}</Chip>)}
      </ChipRow>
      <Loader state={state} skeleton={<Skeleton rows={6} className="h-20" />}>{({ products, more }) => (
        <>
          {!products.length && (
            <Empty icon={Package} title={q ? 'No matches' : 'Nothing here'} action={!q && filter === 'all' && <Link to="/seller/add" className="btn"><Plus size={18} />Add products</Link>}>
              {q ? 'Try another name or barcode.' : filter === 'low' ? 'No product is running low. 👍' : filter === 'off' ? 'Every product is on sale.' : 'Add your first products to start selling.'}
            </Empty>
          )}
          <div className="stagger space-y-2.5">
            {products.map((p) => {
              const low = p.track_stock && p.stock_qty <= p.low_stock_at;
              return (
                <div key={p.id} className={`card flex items-center gap-3 p-3 transition ${p.is_available ? '' : 'opacity-60'}`}>
                  <button className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left" onClick={() => setEditing(p)}>
                    <Thumb image={p.image} icon={p.icon} size="h-14 w-14 text-2xl" />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{p.name}</span>
                      <span className="block text-sm"><b className="text-brand-900">{rupees(p.price_paise)}</b><span className="text-stone-500">{p.sold_by === 'weight' ? '/kg' : ''} · {p.unit_label}</span></span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {p.track_stock
                          ? <Badge tone={low ? 'amber' : 'stone'} icon={low ? TriangleAlert : undefined}>Stock {p.sold_by === 'weight' ? `${p.stock_qty / 1000} kg` : p.stock_qty}</Badge>
                          : <Badge>Always available</Badge>}
                        {p.status === 'pending' && <Badge tone="sky">Waiting for approval</Badge>}
                        {p.status === 'rejected' && <Badge tone="rose">Not in common list</Badge>}
                      </span>
                    </span>
                  </button>
                  <div className="w-24 shrink-0 text-right">
                    <Toggle label={<span className="text-xs font-bold text-stone-500">{p.is_available ? 'On' : 'Off'}</span>} checked={!!p.is_available}
                      onChange={(v) => run(async () => { await patch(`/seller/products/${p.id}`, { is_available: v }); await reload(); }, v ? 'Now selling' : 'Hidden from customers')} />
                  </div>
                </div>
              );
            })}
          </div>
          <Pager page={page} more={more} onPage={setPage} />
        </>
      )}</Loader>
      {editing && <EditSheet product={editing} onClose={() => setEditing(null)} reload={reload} />}
    </Page>
  );
}
