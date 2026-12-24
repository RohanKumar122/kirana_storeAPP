import { ChartColumn, IndianRupee, ReceiptText, Trophy, Users } from 'lucide-react';
import { useLoad } from '../../lib/api.js';
import { day, rupees } from '../../lib/format.js';
import { Loader, Page, SectionTitle, Skeleton } from '../../components/ui.jsx';
import { Bars, Stat } from '../../components/charts.jsx';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Insights() {
  const state = useLoad('/seller/insights');
  return (
    <Page title="Insights" subtitle="Completed orders, last 7 days">
      <Loader state={state} skeleton={<Skeleton rows={3} className="h-32" />}>{({ days, top, customers }) => {
        const best = Math.max(1, ...top.map((t) => t.sales_paise));
        return (
          <>
            <div className="stagger grid grid-cols-3 gap-2">
              <Stat compact label="Sales"  value={rupees(days.reduce((s, d) => s + d.sales_paise, 0))} icon={IndianRupee} />
              <Stat compact label="Orders" value={days.reduce((s, d) => s + d.orders, 0)} icon={ReceiptText} tone="sky" />
              <Stat compact label="Customers" value={customers} icon={Users} tone="amber" />
            </div>
            <Bars title="Sales per day" icon={ChartColumn} data={days.map((d) => ({ label: day(d.day), value: d.sales_paise, text: rupees(d.sales_paise) }))} />
            <div className="card space-y-3 p-5">
              <SectionTitle icon={Trophy}>Best sellers (30 days)</SectionTitle>
              {!top.length && <p className="text-sm text-stone-500">Appears after your first completed orders.</p>}
              <div className="stagger space-y-3">
                {top.map((t, i) => (
                  <div key={t.name + t.unit_label}>
                    <p className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-6 text-center text-base">{MEDALS[i] || <b className="text-stone-400">{i + 1}</b>}</span>
                        <span className="truncate font-bold">{t.name}</span>
                        <span className="shrink-0 text-xs text-stone-500">{t.unit_label}</span>
                      </span>
                      <b className="shrink-0 text-brand-800">{rupees(t.sales_paise)}</b>
                    </p>
                    <div className="mt-1 ml-8 h-2 overflow-hidden rounded-full bg-stone-200/70">
                      <div className="h-full origin-left animate-grow rounded-full bg-brand-500 [animation-name:grow-x]"
                        style={{ width: `${(t.sales_paise / best) * 100}%`, animationDelay: `${i * 80}ms` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        );
      }}</Loader>
    </Page>
  );
}
