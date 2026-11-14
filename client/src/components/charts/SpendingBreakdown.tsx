import { CategoryFill } from '@/components/budgets/CategoryFill';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { formatCurrency } from '@/lib/format';
import type { CurrencyCode } from '@/types/domain';

export function SpendingBreakdown({ items, currency, total, onSelect }: {
  items: Array<{ id: string; name: string; value: number; icon: string; color: string }>;
  currency: CurrencyCode; total: number; onSelect?: (id: string) => void;
}) {
  if (!items.length) return <div className="budget-empty text-sm text-on-surface-variant">No expenses in this period.</div>;
  return <div className="budget-category-list">{items.map((item) => {
    const content = <><span className="budget-category-icon" style={{ color: item.color, backgroundColor: item.color.startsWith('#') ? `${item.color}20` : 'rgb(var(--color-primary-container))' }}><MaterialIcon name={item.icon} className="text-[21px]" /></span><span className="min-w-0"><span className="budget-category-line"><span className="truncate">{item.name}</span><span className="budget-row-amount">{formatCurrency(item.value, currency)}</span></span><CategoryFill value={total > 0 ? item.value / total * 100 : 0} color={item.color} label={`${item.name}: ${total > 0 ? Math.round(item.value / total * 100) : 0}% of spending`} /></span></>;
    return <div className="budget-category-row" key={item.id}>{onSelect ? <button type="button" className="budget-category-main" onClick={() => onSelect(item.id)}>{content}</button> : <div className="budget-category-main">{content}</div>}</div>;
  })}</div>;
}
