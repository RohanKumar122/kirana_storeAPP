const TONES = {
  green: 'bg-brand-50 text-brand-700',
  amber: 'bg-amber-50 text-amber-700',
  sky: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
  rose: 'bg-rose-50 text-rose-700',
  teal: 'bg-teal-50 text-teal-700',
};

export const Stat = ({ label, value, icon: Icon, tone = 'green', compact }) => (
  <div className={`card flex p-3.5 ${compact ? 'flex-col items-start gap-2' : 'items-center gap-3'}`}>
    {Icon && (
      <span className={`flex ${compact ? 'h-9 w-9' : 'h-11 w-11'} shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
        <Icon size={compact ? 18 : 20} />
      </span>
    )}
    <div className="min-w-0">
      <p className="truncate text-xs font-semibold text-stone-500">{label}</p>
      <p className="truncate text-xl font-extrabold tracking-tight">{value}</p>
    </div>
  </div>
);

export function Bars({ title, data, icon: Icon }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure className="card p-5">
      <figcaption className="mb-4 flex items-center gap-2 font-extrabold">
        {Icon && <Icon size={18} className="text-brand-600" />}
        {title}
      </figcaption>
      <div className="flex h-36 items-end gap-1">
        {data.map((d, i) => (
          <div key={d.label} title={`${d.label}: ${d.text ?? d.value}`} aria-label={`${d.label}: ${d.text ?? d.value}`}
            className="group relative flex h-full flex-1 items-end">
            <div className="w-full origin-bottom animate-grow rounded-t-md bg-brand-500 transition group-hover:bg-brand-700"
              style={{ height: `${Math.max(3, (d.value / max) * 100)}%`, opacity: d.value ? 1 : 0.25, animationDelay: `${i * 25}ms` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs font-semibold text-stone-500"><span>{data[0]?.label}</span><span>{data.at(-1)?.label}</span></div>
    </figure>
  );
}
