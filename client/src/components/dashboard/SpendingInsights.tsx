import { useId } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { useReducedMotion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatCurrency } from '@/lib/format';
import { getSpendingInsights } from '@/utils/spending-insights';
import type { CurrencyCode, Expense } from '@/types/domain';

export function SpendingInsights({ expenses, start, end, currency, onAdd, onEdit, onMethod }: {
  expenses: Expense[]; start: Date; end: Date; currency: CurrencyCode;
  onAdd: () => void; onEdit: (expense: Expense) => void; onMethod: (id: string) => void;
}) {
  const id = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  const insight = getSpendingInsights(expenses, start, end);
  if (!insight?.biggest) return <EmptyState title="Your spending story starts here" description="Log an expense to see your daily rhythm and spending habits." actionLabel="Add expense" onAction={onAdd} />;
  const leader = insight.methods[0];
  const share = insight.total > 0 ? Math.round(leader.value / insight.total * 100) : 0;
  const biggestShare = insight.total > 0 ? Math.round(insight.biggest.amount / insight.total * 100) : 0;
  return <div className="spending-story">
    <section className="story-rhythm">
      <div className="budget-section-heading"><h2>Your spending rhythm</h2><span className="section-caption">{insight.bucketDays === 1 ? 'Daily totals' : `${insight.bucketDays}-day totals`}</span></div>
      <p className="story-intro">You spent on <strong>{insight.activeDays} of {insight.days} days</strong>, averaging <strong>{formatCurrency(insight.average, currency)} a day</strong>.</p>
      <div className="story-timeline" role="img" aria-label={`Spending timeline: ${insight.activeDays} active days, ${formatCurrency(insight.total, currency)} total`}>
        <ResponsiveContainer width="100%" height="100%"><AreaChart data={insight.series} margin={{ top: 12, left: 4, right: 8, bottom: 0 }}>
          <defs><linearGradient id={`story-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity={.16} /><stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="rgb(var(--color-outline-variant))" strokeDasharray="3 4" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={35} tick={{ fill: 'rgb(var(--color-on-surface-variant))', fontSize: 10, fontFamily: 'inherit' }} />
          <Tooltip formatter={(value: number) => [formatCurrency(value, currency), 'Spent']} contentStyle={{ borderRadius: 10, border: '1px solid rgb(var(--color-outline))', background: 'rgb(var(--color-surface-container-lowest))', color: 'rgb(var(--color-on-surface))', fontSize: 12 }} />
          <Area type="linear" dataKey="value" stroke="rgb(var(--color-primary))" strokeWidth={2} fill={`url(#story-${id})`} isAnimationActive={!reducedMotion} animationDuration={500} dot={insight.series.length === 1 ? { r: 4 } : false} />
        </AreaChart></ResponsiveContainer>
      </div>
      <details className="story-data"><summary>View daily amounts</summary><dl>{insight.series.map((day) => <div key={day.key}><dt>{day.label}</dt><dd>{formatCurrency(day.value, currency)}</dd></div>)}</dl></details>
    </section>
    <section className="story-observation">
      <div className="story-observation-title"><MaterialIcon name="receipt_long" className="text-[21px]" /><h2>The biggest moment</h2></div>
      <p><strong>{insight.biggest.note || insight.biggest.merchant || insight.biggest.category}</strong> was your largest expense at <strong>{formatCurrency(insight.biggest.amount, currency)}</strong> — {biggestShare}% of spending in these dates.</p>
      <div className="story-proportion" aria-hidden="true"><span style={{ width: `${biggestShare}%` }} /></div>
      <button type="button" className="story-link" onClick={() => onEdit(insight.biggest!)}>View expense · {format(parseISO(insight.biggest.date), 'd MMM')}<MaterialIcon name="arrow_forward" className="text-[17px]" /></button>
    </section>
    <section className="story-observation">
      <div className="story-observation-title"><MaterialIcon name="account_balance_wallet" className="text-[21px]" /><h2>How you paid</h2></div>
      <p>{insight.methods.length === 1 ? <>All of your logged spending went through <strong>{leader.name}</strong>.</> : <><strong>{leader.name}</strong> handled <strong>{share}%</strong> of your spending across {insight.methods.length} payment methods.</>}</p>
      <div className="story-payment-strip" aria-hidden="true">{insight.methods.map((method, index) => <span key={method.id} style={{ width: `${insight.total > 0 ? method.value / insight.total * 100 : 0}%`, opacity: Math.max(.3, 1 - index * .17) }} />)}</div>
      <div className="story-methods">{insight.methods.map((method, index) => <button type="button" key={method.id} onClick={() => onMethod(method.id)}><i style={{ opacity: Math.max(.3, 1 - index * .17) }} /><span>{method.name}</span><span>{formatCurrency(method.value, currency)}</span></button>)}</div>
    </section>
  </div>;
}
