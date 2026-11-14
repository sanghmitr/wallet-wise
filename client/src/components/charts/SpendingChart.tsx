import { useReducedMotion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import type { CurrencyCode } from '@/types/domain';

export function SpendingChart({ series, currency, label, activeMonth }: {
  series: Array<{ key: string; month: string; value: number }>;
  currency: CurrencyCode; label: string; activeMonth: string;
}) {
  const reducedMotion = useReducedMotion();
  return <div className="budget-chart-panel">
    <div className="budget-chart" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%"><BarChart data={series} margin={{ top: 12, right: 0, bottom: 0, left: 0 }} barCategoryGap="25%" maxBarSize={26}>
        <CartesianGrid vertical={false} stroke="rgb(var(--color-outline-variant))" strokeDasharray="3 4" />
        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--color-on-surface-variant))', fontSize: 10, fontFamily: 'inherit' }} dy={4} />
        <YAxis orientation="right" width={43} axisLine={false} tickLine={false} tickCount={4} domain={[0, (max: number) => Math.max(max, 1)]} tick={{ fill: 'rgb(var(--color-on-surface-variant))', fontSize: 9, fontFamily: 'inherit' }} tickFormatter={(value) => formatCompactCurrency(value, currency)} />
        <Tooltip cursor={{ fill: 'rgb(var(--color-primary) / .05)' }} formatter={(value: number) => [formatCurrency(value, currency), 'Expenses']} contentStyle={{ borderRadius: 12, border: '1px solid rgb(var(--color-outline))', background: 'rgb(var(--color-surface-container-lowest))', color: 'rgb(var(--color-on-surface))', fontSize: 12 }} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} animationDuration={reducedMotion ? 0 : 500} isAnimationActive={!reducedMotion}>{series.map((item) => <Cell key={item.key} fill={item.key === activeMonth ? 'rgb(var(--color-primary))' : 'rgb(var(--color-primary) / .3)'} />)}</Bar>
      </BarChart></ResponsiveContainer>
    </div>
    <ul className="sr-only">{series.map((item) => <li key={item.key}>{item.month}: {formatCurrency(item.value, currency)}</li>)}</ul>
    {!series.some((item) => item.value > 0) && <p className="pb-3 text-center text-xs text-on-surface-variant">No expenses in these months.</p>}
  </div>;
}
