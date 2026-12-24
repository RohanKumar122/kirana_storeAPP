import { toPaise } from '../../lib/format.js';
import { Field } from '../../components/ui.jsx';

const Rupee = (props) => (
  <div className="relative">
    <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-bold text-stone-400">₹</span>
    <input className="input pl-9" type="number" step="0.01" {...props} />
  </div>
);

export function StockFields({ soldBy, defaults = {} }) {
  const loose = soldBy === 'weight';
  const unit = loose ? 'per kg' : 'each';
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Selling price (${unit})`}><Rupee name="price" min="0.01" defaultValue={defaults.price} required /></Field>
        <Field label={`MRP (${unit})`}><Rupee name="mrp" min="0" defaultValue={defaults.mrp} /></Field>
      </div>
      <Field label={loose ? 'Stock (kg)' : 'Stock (pieces)'}><input className="input" name="stock" type="number" min="0" step={loose ? '0.001' : '1'} defaultValue={defaults.stock ?? 10} /></Field>
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-surface/50 p-3 text-sm font-semibold">
        <input type="checkbox" name="track" defaultChecked={defaults.track ?? true} className="h-5 w-5 accent-brand-600" />
        Count stock <span className="font-normal text-stone-500">(untick if always available)</span>
      </label>
    </>
  );
}

// Turns the form values into what the API expects (paise, grams).
export const listingFrom = (f, soldBy) => ({
  price_paise: toPaise(f.price),
  mrp_paise: toPaise(f.mrp),
  stock_qty: Math.round(Number(f.stock || 0) * (soldBy === 'weight' ? 1000 : 1)),
  track_stock: f.track === 'on',
});
