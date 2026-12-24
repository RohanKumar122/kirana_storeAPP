import { useState } from 'react';
import { Camera, CircleCheck, ImagePlus, LayoutGrid, ListChecks, PackagePlus, PackageSearch, PenLine, ScanBarcode, Search } from 'lucide-react';
import { api, post, useLoad } from '../../lib/api.js';
import { fromPaise, rupees, shrinkImage, toPaise } from '../../lib/format.js';
import {
  Badge, Busy, Chip, ChipRow, Empty, Field, Loader, Page, Pager, SearchBar, Segmented, Sheet, Skeleton, Thumb,
  formData, toast, useAction, useDebounced,
} from '../../components/ui.jsx';
import Scanner from '../../components/Scanner.jsx';
import { StockFields, listingFrom } from './ListingFields.jsx';

// Fastest way: tick products from the common list, type a price, save once.
function QuickAdd({ categories }) {
  const [category, setCategory] = useState(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState({});
  const term = useDebounced(q);
  const state = useLoad(`/seller/catalog?page=${page}${category ? `&category=${category}` : ''}&q=${encodeURIComponent(term)}`);
  const [busy, run] = useAction();
  const chosen = Object.entries(picked).filter(([, v]) => Number(v.price) > 0);

  const save = () => run(async () => {
    await post('/seller/products', {
      items: chosen.map(([productId, v]) => ({
        product_id: Number(productId), price_paise: toPaise(v.price), mrp_paise: v.mrp,
        stock_qty: Math.round(Number(v.stock || 0) * (v.loose ? 1000 : 1)),
      })),
    });
    setPicked({});
    await state.reload();
  }, 'Added to your shop');

  const set = (p, patch) => setPicked((old) => ({
    ...old,
    [p.id]: { price: '', stock: '10', mrp: p.mrp_paise, loose: p.sold_by === 'weight', ...old[p.id], ...patch },
  }));

  return (
    <>
      <p className="px-1 text-sm text-stone-500">Type a price next to each product you sell, then save them all at once.</p>
      <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search the common list" />
      <ChipRow>
        <Chip icon={LayoutGrid} active={!category} onClick={() => { setCategory(null); setPage(1); }}>My shop type</Chip>
        {categories.map((c) => <Chip key={c.id} active={category === c.id} onClick={() => { setCategory(c.id); setPage(1); }}>{c.icon} {c.name}</Chip>)}
      </ChipRow>
      <Loader state={state} skeleton={<Skeleton rows={5} className="h-28" />}>{({ products, more }) => (
        <>
          {!products.length && <Empty icon={PackageSearch} title="Not in the common list">Use “New product” to add it yourself.</Empty>}
          <div className="stagger space-y-2.5">
            {products.map((p) => {
              const ready = Number(picked[p.id]?.price) > 0;
              return (
                <div key={p.id} className={`card p-3 transition ${ready ? 'ring-2 ring-brand-400/70' : ''}`}>
                  <div className="flex items-center gap-3">
                    <Thumb image={p.image} icon={p.icon} size="h-12 w-12 text-2xl" />
                    <div className="min-w-0 flex-1">
                      <p className="leading-tight font-bold">{p.name}</p>
                      <p className="truncate text-xs text-stone-500">{[p.name_hi, p.brand, p.unit_label, p.mrp_paise && `MRP ${rupees(p.mrp_paise)}`].filter(Boolean).join(' · ')}</p>
                    </div>
                    {p.listed_id && <Badge tone="green" icon={CircleCheck}>Added</Badge>}
                    {ready && <CircleCheck size={22} className="animate-pop text-brand-600" />}
                  </div>
                  {!p.listed_id && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <input className="input py-2.5" type="number" min="0.01" step="0.01" aria-label={`Price of ${p.name}`} placeholder={`Price ₹${p.sold_by === 'weight' ? '/kg' : ''}`} value={picked[p.id]?.price || ''} onChange={(e) => set(p, { price: e.target.value })} />
                      <input className="input py-2.5" type="number" min="0" aria-label={`Stock of ${p.name}`} placeholder={p.sold_by === 'weight' ? 'Stock kg (10)' : 'Stock (10)'} value={picked[p.id] ? picked[p.id].stock : ''} onChange={(e) => set(p, { stock: e.target.value })} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Pager page={page} more={more} onPage={setPage} />
        </>
      )}</Loader>
      {chosen.length > 0 && (
        <button className="btn fixed inset-x-4 bottom-28 z-10 mx-auto max-w-md animate-fade-up shadow-2xl" disabled={busy} onClick={save}>
          <Busy busy={busy}><PackagePlus size={19} />Add {chosen.length} product{chosen.length > 1 ? 's' : ''} to my shop</Busy>
        </button>
      )}
    </>
  );
}

function NewProduct({ categories, barcode = '', suggestion, onDone }) {
  const [soldBy, setSoldBy] = useState('unit');
  const [image, setImage] = useState(null);
  const [busy, run] = useAction();
  const submit = (e) => {
    const form = e.currentTarget;
    const f = formData(e);
    run(async () => {
      await post('/seller/custom-products', {
        category_id: Number(f.category_id), name: f.name, name_hi: f.name_hi, brand: f.brand, unit_label: f.unit_label,
        sold_by: soldBy, barcode: f.barcode, ...(image ? { image_data: image } : {}), ...listingFrom(f, soldBy),
      });
      form.reset();
      setImage(null);
      onDone?.();
    }, 'Product added');
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="group flex cursor-pointer items-center gap-4 rounded-3xl border-2 border-dashed border-brand-200 bg-surface/40 p-4 transition hover:border-brand-400 hover:bg-surface/70">
        {image
          ? <img src={image} alt="" className="h-20 w-20 animate-pop rounded-2xl object-cover shadow" />
          : <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-surface-2 text-brand-600 transition group-hover:scale-105"><ImagePlus size={30} /></span>}
        <span><b className="block">{image ? 'Change photo' : 'Add a photo'}</b><span className="text-sm text-stone-500">Optional · helps customers recognise it</span></span>
        <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
          const file = e.target.files[0];
          try { setImage(file ? await shrinkImage(file, 600) : null); } catch { toast('Could not read that photo', true); }
        }} />
      </label>
      <Field label="Category"><select className="input" name="category_id" required>{categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></Field>
      <Field label="Product name"><input className="input" name="name" defaultValue={suggestion?.name} minLength={2} maxLength={100} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Hindi name"><input className="input" name="name_hi" maxLength={100} /></Field>
        <Field label="Brand"><input className="input" name="brand" defaultValue={suggestion?.brand} maxLength={60} /></Field>
      </div>
      <Field label="Sold as">
        <Segmented value={soldBy} onChange={setSoldBy} options={[{ value: 'unit', label: 'Packet / piece' }, { value: 'weight', label: 'Loose by weight' }]} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pack size"><input className="input" name="unit_label" key={soldBy} defaultValue={soldBy === 'weight' ? 'per kg' : suggestion?.unit_label} placeholder="500 g" maxLength={30} required /></Field>
        <Field label="Barcode"><input className="input" name="barcode" defaultValue={barcode} inputMode="numeric" pattern="[0-9]{6,14}" maxLength={14} /></Field>
      </div>
      <StockFields soldBy={soldBy} />
      <button className="btn w-full" disabled={busy}><Busy busy={busy}><PackagePlus size={18} />Add product</Busy></button>
    </form>
  );
}

function Scan({ categories, canCreate }) {
  const [result, setResult] = useState(null);
  const [camera, setCamera] = useState(true);
  const [busy, run] = useAction();
  const lookup = (code) => run(async () => {
    const found = await api(`/seller/barcode/${code}`);
    setResult({ ...found, code });
    setCamera(false);
  });
  const next = () => { setResult(null); setCamera(true); };
  const p = result?.product;

  return (
    <>
      {camera && <div className="card overflow-hidden p-2"><Scanner onCode={lookup} /></div>}
      <form className="flex gap-2" onSubmit={(e) => { const f = formData(e); lookup(f.code); }}>
        <div className="relative flex-1">
          <ScanBarcode size={19} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-400" />
          <input className="input pl-11" name="code" inputMode="numeric" pattern="[0-9]{6,14}" placeholder="Type or use USB scanner" aria-label="Barcode number" required />
        </div>
        <button className="btn shrink-0" disabled={busy}><Search size={18} />Find</button>
      </form>
      {p && (
        <Sheet title={p.name} onClose={next}>
          <div className="mb-4 flex items-center gap-3">
            <Thumb image={p.image} icon={p.icon} size="h-16 w-16 text-3xl" />
            <p className="text-sm text-stone-500">{[p.brand, p.unit_label, result.code].filter(Boolean).join(' · ')}</p>
          </div>
          {p.listed_id ? (
            <><p className="mb-3 flex items-center gap-2 font-semibold text-brand-700"><CircleCheck size={18} />Already in your shop. Edit it from Products.</p><button className="btn w-full" onClick={next}><ScanBarcode size={18} />Scan next</button></>
          ) : (
            <form className="space-y-4" onSubmit={(e) => { const f = formData(e); run(async () => { await post('/seller/products', { items: [{ product_id: p.id, ...listingFrom(f, p.sold_by) }] }); next(); }, 'Added. Scan the next one.'); }}>
              <StockFields soldBy={p.sold_by} defaults={{ price: fromPaise(p.mrp_paise), mrp: fromPaise(p.mrp_paise) }} />
              <button className="btn w-full" disabled={busy}><Busy busy={busy}><PackagePlus size={18} />Add to my shop</Busy></button>
            </form>
          )}
        </Sheet>
      )}
      {result && !p && (
        <Sheet title="New barcode" onClose={next}>
          {canCreate
            ? <NewProduct categories={categories} barcode={result.code} suggestion={result.suggestion} onDone={next} />
            : <Empty icon={ScanBarcode}>This barcode is not in the common list, and your plan does not allow adding new products.</Empty>}
        </Sheet>
      )}
      {!camera && !result && <button className="btn-soft w-full" onClick={next}><Camera size={18} />Open camera</button>}
    </>
  );
}

export default function AddProducts({ me }) {
  const [tab, setTab] = useState('list');
  const state = useLoad('/seller/categories');
  const canScan = me.features.includes('barcode_scanner');
  const canCreate = me.features.includes('custom_products');
  return (
    <Page title="Add products" subtitle="Three quick ways to fill your shop">
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'list', label: 'From list', icon: ListChecks },
        ...(canScan ? [{ value: 'scan', label: 'Scan', icon: ScanBarcode }] : []),
        ...(canCreate ? [{ value: 'new', label: 'New', icon: PenLine }] : []),
      ]} />
      <Loader state={state}>{({ categories }) => (
        <div key={tab} className="animate-fade-up space-y-3">
          {tab === 'list' && <QuickAdd categories={categories} />}
          {tab === 'scan' && <Scan categories={categories} canCreate={canCreate} />}
          {tab === 'new' && <div className="card p-5"><NewProduct categories={categories} /></div>}
        </div>
      )}</Loader>
    </Page>
  );
}
