import { useEffect, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { SpendingChart } from '@/components/charts/SpendingChart';
import { Button } from '@/components/ui/Button';
import { EditorSheet } from '@/components/ui/EditorSheet';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { CategoryFill } from './CategoryFill';
import { BudgetSort } from './BudgetSort';
import { formatCurrency, formatMonthLabel } from '@/lib/format';
import { getBudgets } from '@/services/budgets';
import { useAppData } from '@/store/AppDataContext';
import { filterBudgetTrackedExpenses, getBudgetTrackedTotal, sumExpenses } from '@/utils/analytics';
import { getBudgetChartSeries, getRankedCategories, type CategorySort } from '@/utils/budget-analytics';
import type { Budget } from '@/types/domain';

interface BudgetManagerProps {
  month: string;
  onViewCategories: () => void;
}

export function BudgetManager({ month, onViewCategories }: BudgetManagerProps) {
  const { budgets, categories, expenses, settings, saveBudget, canPerformServerActions } = useAppData();
  const currentMonth = format(new Date(), 'yyyy-MM');
  const [monthBudgets, setMonthBudgets] = useState<Budget[]>(budgets);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState<CategorySort>('highest');
  const [editing, setEditing] = useState<{ category: string; limit: number; month: string } | null>(null);
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    if (month === currentMonth) {
      setMonthBudgets(budgets);
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setMonthBudgets([]);
    void getBudgets(month).then((data) => { if (active) setMonthBudgets(data); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, currentMonth, budgets, retry]);

  const monthExpenses = expenses.filter((expense) => expense.date.startsWith(month));
  const spent = sumExpenses(monthExpenses);
  const includedSpent = sumExpenses(filterBudgetTrackedExpenses(monthExpenses, categories));
  const excludedSpent = spent - includedSpent;
  const totalBudget = getBudgetTrackedTotal(monthBudgets, categories);
  const remaining = totalBudget - includedSpent;
  const usedPercent = totalBudget > 0 ? includedSpent / totalBudget * 100 : 0;
  const series = getBudgetChartSeries(expenses, month);
  const ranked = getRankedCategories(categories, expenses, month, sort);
  const pending = loading || error;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    const value = Number(limit);
    if (!Number.isFinite(value) || value < 0) return;
    setSaving(true);
    try {
      const saved = await saveBudget({ category: editing.category, month: editing.month, limit: value });
      if (saved) {
        setMonthBudgets((current) => [...current.filter((budget) => budget.category !== saved.category), saved]);
        setEditing(null);
      }
    } finally { setSaving(false); }
  }

  const summary = <>
    <div className="budget-metrics">
      <div className="budget-metric"><span><MaterialIcon name="north_east" className="text-[17px]" />Expenses</span><strong>{formatCurrency(spent, settings.currency)}</strong></div>
      <div className={`budget-metric ${remaining < 0 && totalBudget > 0 ? 'is-over' : 'is-remaining'}`}>
        <span><MaterialIcon name="savings" className="text-[17px]" />{remaining < 0 && totalBudget > 0 ? 'Over budget' : 'Budget left'}</span>
        <strong>{loading ? 'Loading…' : error ? 'Unavailable' : totalBudget > 0 ? formatCurrency(Math.abs(remaining), settings.currency) : 'Set a budget'}</strong>
      </div>
    </div>
    {!pending && totalBudget > 0 && <div className="budget-pace"><div className="flex items-baseline justify-between gap-3"><span>{Math.round(usedPercent)}% used</span><span>{formatCurrency(totalBudget, settings.currency)} limit</span></div><CategoryFill value={usedPercent} color={remaining < 0 ? 'rgb(var(--color-error))' : 'rgb(var(--color-primary))'} label={`${Math.round(usedPercent)}% of monthly budget used`} />{excludedSpent > 0 && <p>{formatCurrency(excludedSpent, settings.currency)} outside budget</p>}</div>}
  </>;

  return <div className="space-y-5">
    {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-error/30 p-3 text-sm"><span>Couldn’t load budget limits.</span><button type="button" className="min-h-11 text-primary" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>}
      <section aria-labelledby="budget-spending-title">
        <div className="budget-section-heading"><h2 id="budget-spending-title">Monthly spending</h2></div>
        <SpendingChart series={series} currency={settings.currency} activeMonth={month} label={`Six months of expenses ending ${formatMonthLabel(month)}`} />
      </section>
      {summary}
      <section>
        <div className="budget-section-heading"><h2>All categories</h2><BudgetSort value={sort} onChange={setSort} /></div>
        {!canPerformServerActions && <p className="mb-3 text-sm text-on-surface-variant">Connect to edit your limits.</p>}
        {ranked.length ? <div className="budget-category-list" aria-busy={loading}>{ranked.map((category) => {
          const categoryLimit = monthBudgets.find((budget) => budget.category === category.name)?.limit ?? 0;
          const usage = categoryLimit > 0 ? category.spent / categoryLimit * 100 : 0;
          const over = categoryLimit > 0 && category.spent > categoryLimit;
          return <button key={category.id} type="button" className={`budget-limit-row ${!category.includeInMonthlyBudget ? 'is-excluded' : ''}`} disabled={!category.includeInMonthlyBudget || pending || !canPerformServerActions} onClick={() => { setEditing({ category: category.name, limit: categoryLimit, month }); setLimit(categoryLimit ? String(categoryLimit) : ''); }} aria-label={category.includeInMonthlyBudget ? `Edit ${category.name} limit${categoryLimit ? `, ${formatCurrency(categoryLimit, settings.currency)}` : ''}` : `${category.name}, outside monthly budget`}>
            <span className="budget-category-icon" style={{ backgroundColor: `${category.color}20`, color: category.color }}><MaterialIcon name={category.icon} className="text-[21px]" /></span>
            <span className="min-w-0"><span className="budget-category-line"><span className="truncate">{category.name}</span><span className="budget-row-amount">{formatCurrency(category.spent, settings.currency)}</span></span>{category.includeInMonthlyBudget ? <><CategoryFill value={usage} color={over ? 'rgb(var(--color-error))' : category.color} label={categoryLimit > 0 ? `${Math.round(usage)}% of ${category.name} limit used` : 'No limit set'} /><span className={`budget-limit-meta ${over ? 'text-error' : 'text-on-surface-variant'}`}><span>{loading ? 'Loading…' : error ? 'Limit unavailable' : categoryLimit > 0 ? `of ${formatCurrency(categoryLimit, settings.currency)}` : 'Set limit'}</span><span>{categoryLimit > 0 && !pending ? over ? `${formatCurrency(category.spent - categoryLimit, settings.currency)} over` : `${Math.round(usage)}%` : <MaterialIcon name="edit" className="text-[14px]" />}</span></span></> : <span className="budget-excluded"><MaterialIcon name="pause_circle" className="text-[13px]" />Outside monthly budget</span>}</span>
          </button>;
        })}</div> : <div className="budget-empty"><MaterialIcon name="category" className="text-[28px] text-primary" /><h3>No budget categories yet</h3><p>Add a category above to set your first limit.</p><button type="button" onClick={onViewCategories} className="budget-text-action">Manage categories →</button></div>}
      </section>
    <EditorSheet open={Boolean(editing)} title={editing?.category ?? 'Budget limit'} onClose={() => { if (!saving) setEditing(null); }}>
      <form className="space-y-5" onSubmit={handleSave}><p className="text-sm text-on-surface-variant">{editing ? formatMonthLabel(editing.month) : ''}</p><label className="block space-y-2 text-sm"><span>Monthly limit ({settings.currency})</span><input className="ledger-input" type="number" inputMode="decimal" min="0" step="0.01" required value={limit} onChange={(event) => setLimit(event.target.value)} placeholder="0" disabled={saving} /></label><p className="text-xs text-on-surface-variant">Set to 0 to remove this limit.</p><Button type="submit" className="w-full" disabled={saving || !canPerformServerActions}>{saving ? 'Saving…' : 'Save limit'}</Button></form>
    </EditorSheet>
  </div>;
}
