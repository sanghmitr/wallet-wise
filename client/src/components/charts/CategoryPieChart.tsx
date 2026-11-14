import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useReducedMotion } from 'framer-motion';
import { formatCurrency } from '@/lib/format';
import { useAppData } from '@/store/AppDataContext';

export function CategoryPieChart({ data, onSelect }: { data: Array<{ name: string; value: number; color?: string }>; onSelect?: (name: string) => void }) {
  const { settings } = useAppData();
  const reducedMotion = useReducedMotion();
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const rest = data.slice(3).reduce((sum, item) => sum + item.value, 0);
  const slices = [...data.slice(0, 3).map((item, index) => ({ ...item, color: item.color ?? `rgb(var(--color-chart-${index + 1}))`, grouped: false })), ...(rest > 0 ? [{ name: 'Other categories', value: rest, color: 'rgb(var(--color-outline))', grouped: true }] : [])];
  if (total <= 0) return null;
  return <section className="payment-category-chart" aria-label="Category share for filtered expenses">
    <div className="payment-donut" role="img" aria-label={data.map((item) => `${item.name}: ${Math.round(item.value / total * 100)}%`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={slices} dataKey="value" nameKey="name" innerRadius={43} outerRadius={58} paddingAngle={slices.length > 1 ? 3 : 0} stroke="none" animationDuration={500} isAnimationActive={!reducedMotion}>{slices.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value: number) => formatCurrency(value, settings.currency)} contentStyle={{ borderRadius: 10, border: '1px solid rgb(var(--color-outline))', background: 'rgb(var(--color-surface-container-lowest))', color: 'rgb(var(--color-on-surface))', fontSize: 12 }} /></PieChart></ResponsiveContainer>
      <span className="payment-donut-center"><strong>{data.length}</strong><span>{data.length === 1 ? 'category' : 'categories'}</span></span>
    </div>
    <div className="payment-chart-legend"><h2>Spending mix</h2>{slices.map((item) => {
      const contents = <><i style={{ backgroundColor: item.color }} /><span>{item.name}</span><strong>{Math.round(item.value / total * 100)}%</strong></>;
      return onSelect && !item.grouped ? <button type="button" key={item.name} onClick={() => onSelect(item.name)} aria-label={`Filter ${item.name}, ${Math.round(item.value / total * 100)} percent`}>{contents}</button> : <div key={item.name}>{contents}</div>;
    })}</div>
    <ul className="sr-only">{data.map((item) => <li key={item.name}>{item.name}: {formatCurrency(item.value, settings.currency)}</li>)}</ul>
  </section>;
}
