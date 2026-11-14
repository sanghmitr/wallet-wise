import { useState } from 'react';
import { addDays, differenceInCalendarDays, endOfDay, endOfMonth, format, isWithinInterval, parseISO, startOfDay, startOfMonth, subDays } from 'date-fns';
import { Link } from 'react-router-dom';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ViewTransition } from '@/components/ui/ViewTransition';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { EditorSheet } from '@/components/ui/EditorSheet';
import { Button } from '@/components/ui/Button';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import { SpendingInsights } from '@/components/dashboard/SpendingInsights';
import { CategoryFill } from '@/components/budgets/CategoryFill';
import { getDaysUntilBillingCycleClose, getNextBillingCycleCloseDate } from '@/lib/billing-cycles';
import { getPaymentMethodMeta } from '@/lib/payment-methods';
import { formatCurrency } from '@/lib/format';
import { useAppData } from '@/store/AppDataContext';
import { filterBudgetTrackedExpenses, getBudgetTrackedTotal, getSortedExpenses, sumExpenses } from '@/utils/analytics';

type DashboardRange = 'this-month' | 'last-30-days' | 'custom';
const ranges = [{ value: 'this-month', label: 'This month' }, { value: 'last-30-days', label: 'Last 30 days' }, { value: 'custom', label: 'Custom' }];

export function DashboardPage() {
  const { expenses, budgets, categories, paymentMethods, settings, openCreateExpense, openEditExpense, deleteExpense } = useAppData();
  const [range, setRange] = useState<DashboardRange>('this-month');
  const [view, setView] = useState('transactions');
  const [customStart, setCustomStart] = useState(format(subDays(new Date(), 6), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedMethod, setSelectedMethod] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const today = new Date();
  const month = format(today, 'yyyy-MM');
  const start = range === 'this-month' ? startOfMonth(today) : range === 'last-30-days' ? startOfDay(subDays(today, 29)) : startOfDay(parseISO(customStart));
  const end = range === 'custom' ? endOfDay(parseISO(customEnd)) : endOfDay(today);
  const validDates = !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && start <= end;
  const rangeExpenses = validDates ? expenses.filter((expense) => isWithinInterval(parseISO(expense.date), { start, end })) : [];
  const previousEnd = endOfDay(subDays(start, 1));
  const previousStart = range === 'this-month' ? startOfMonth(previousEnd) : startOfDay(addDays(previousEnd, -differenceInCalendarDays(end, start)));
  const previousExpenses = validDates ? expenses.filter((expense) => isWithinInterval(parseISO(expense.date), { start: previousStart, end: range === 'this-month' ? endOfMonth(previousEnd) : previousEnd })) : [];
  const spent = sumExpenses(rangeExpenses);
  const previousSpent = sumExpenses(previousExpenses);
  const change = previousSpent > 0 ? (spent - previousSpent) / previousSpent * 100 : null;
  // Monthly limits always use current-month expenses, independently of the activity range.
  const monthlyExpenses = expenses.filter((expense) => expense.date.startsWith(month) && expense.date <= format(today, 'yyyy-MM-dd'));
  const budgetSpent = sumExpenses(filterBudgetTrackedExpenses(monthlyExpenses, categories));
  const totalBudget = getBudgetTrackedTotal(budgets, categories);
  const remaining = totalBudget - budgetSpent;
  const usage = totalBudget > 0 ? budgetSpent / totalBudget * 100 : 0;
  const excluded = sumExpenses(monthlyExpenses) - budgetSpent;
  const transactions = getSortedExpenses(rangeExpenses.filter((expense) => (selectedMethod === 'all' || expense.paymentMethodId === selectedMethod) && (selectedCategory === 'all' || expense.category === selectedCategory)));
  const filterCount = Number(selectedMethod !== 'all') + Number(selectedCategory !== 'all');
  const nextCard = paymentMethods.filter((method) => method.type === 'credit_card' && method.billingCycleDay).map((method) => ({ ...method, days: getDaysUntilBillingCycleClose(method.billingCycleDay!) })).filter((method) => method.days >= 0 && method.days <= 7).sort((a, b) => a.days - b.days)[0];
  const comparison = range === 'this-month' ? 'vs last month' : range === 'last-30-days' ? 'vs previous 30 days' : 'vs previous period';

  return <div className="workspace-screen">
    <header className="budget-page-header"><h1>Home</h1><button type="button" className="budget-add" onClick={openCreateExpense}><MaterialIcon name="add" className="text-[18px]" />Add expense</button></header>
    <SegmentedControl label="Spending date range" value={range} options={ranges} onChange={(value) => setRange(value as DashboardRange)} />
    {range === 'custom' && <div className="date-fields"><label>From<input className="ledger-input" type="date" value={customStart} max={customEnd || undefined} onChange={(event) => setCustomStart(event.target.value)} /></label><label>To<input className="ledger-input" type="date" value={customEnd} min={customStart || undefined} onChange={(event) => setCustomEnd(event.target.value)} /></label></div>}
    {!validDates && <p role="alert" className="text-sm text-error">Choose a valid start and end date.</p>}
    <section className="spending-summary" aria-label="Spending and monthly budget">
      <div className="summary-head"><span>Total spent</span><span>{validDates ? `${format(start, 'd MMM')} – ${format(end, 'd MMM')}` : 'Choose dates'}</span></div>
      <p className="summary-amount" key={`${spent}-${range}`}>{formatCurrency(spent, settings.currency)}</p>
      <div className="summary-comparison"><span>{rangeExpenses.length} expense{rangeExpenses.length === 1 ? '' : 's'}</span>{change !== null && <span><MaterialIcon name={change > 0 ? 'trending_up' : 'trending_down'} className="text-[15px]" />{Math.abs(change).toFixed(0)}% {change > 0 ? 'more' : 'less'} {comparison}</span>}</div>
      <Link to="/budgets" className="summary-budget">
        <span><span className="summary-budget-label">{format(today, 'MMMM')} budget</span><span className={`summary-budget-value ${remaining < 0 ? 'text-error' : 'text-tertiary'}`}>{totalBudget > 0 ? `${formatCurrency(Math.abs(remaining), settings.currency)} ${remaining < 0 ? 'over' : 'left'}` : 'Set a monthly budget'}<MaterialIcon name="chevron_right" className="text-[18px]" /></span></span>
        {totalBudget > 0 && <span className="summary-budget-meter"><span>{Math.round(usage)}% used</span><CategoryFill value={usage} color={remaining < 0 ? 'rgb(var(--color-error))' : 'rgb(var(--color-primary))'} label={`${Math.round(usage)}% of monthly budget used`} /></span>}
      </Link>
      {excluded > 0 && <p className="summary-footnote">{formatCurrency(excluded, settings.currency)} excluded from this month’s budget</p>}
    </section>
    <SegmentedControl label="Home views" value={view} options={[{ value: 'transactions', label: 'Transactions' }, { value: 'insights', label: 'Insights' }]} onChange={setView} panelId="home-view" />
    <ViewTransition viewKey={view} id="home-view" labelledBy={`home-view-tab-${view}`} className="workspace-stack">
      {view === 'transactions' ? <>
        <div className="workspace-toolbar home-filter-toolbar">{paymentMethods.length > 1 ? <ChoiceChips label="Payment method" hideLabel value={selectedMethod} onChange={setSelectedMethod} options={[{ value: 'all', label: 'All methods' }, ...paymentMethods.map((item) => ({ value: item.id, label: item.name, icon: getPaymentMethodMeta(item.type).icon }))]} /> : <span className="text-xs text-on-surface-variant">{transactions.length} expense{transactions.length === 1 ? '' : 's'}</span>}<button type="button" className="filter-trigger" aria-label={`Transaction filters${filterCount ? `, ${filterCount} active` : ''}`} onClick={() => setFiltersOpen(true)}><MaterialIcon name="tune" className="text-[19px]" /><span className="sr-only">Filters</span>{filterCount > 0 && <span>{filterCount}</span>}</button></div>
        {selectedCategory !== 'all' && <div className="active-filters"><button onClick={() => setSelectedCategory('all')} aria-label={`Remove ${selectedCategory} filter`}>{selectedCategory}<MaterialIcon name="close" className="text-[16px]" /></button><button className="clear-filters" onClick={() => { setSelectedMethod('all'); setSelectedCategory('all'); }}>Clear all</button></div>}
        {!expenses.length ? <EmptyState title="Your ledger starts here" description="Add your first expense to see where your money goes." actionLabel="Add expense" onAction={openCreateExpense} /> : <RecentTransactions compact expenses={transactions} summaryLabel={filterCount ? 'Filtered spending' : undefined} onEdit={openEditExpense} onDelete={(id) => void deleteExpense(id)} />}
      </> : <>
        {nextCard && <Link className="cycle-notice" to={`/payments?method=${encodeURIComponent(nextCard.id)}&view=analytics`}><MaterialIcon name="credit_card" className="text-[20px] text-primary" /><span className="min-w-0"><strong>{nextCard.name}</strong><span>Statement closes {nextCard.days === 0 ? 'today' : format(getNextBillingCycleCloseDate(nextCard.billingCycleDay!), 'd MMM')}</span></span><MaterialIcon name="chevron_right" className="text-[18px]" /></Link>}
        <SpendingInsights expenses={rangeExpenses} start={start} end={end} currency={settings.currency} onAdd={openCreateExpense} onEdit={openEditExpense} onMethod={(id) => { setSelectedMethod(id); setView('transactions'); }} />
      </>}
    </ViewTransition>
    <EditorSheet open={filtersOpen} title="Transaction filters" onClose={() => setFiltersOpen(false)}><div className="space-y-5">
      <ChoiceChips label="Payment method" wrap value={selectedMethod} onChange={setSelectedMethod} options={[{ value: 'all', label: 'All methods' }, ...paymentMethods.map((item) => ({ value: item.id, label: item.name, icon: getPaymentMethodMeta(item.type).icon }))]} />
      <ChoiceChips label="Category" wrap value={selectedCategory} onChange={setSelectedCategory} options={[{ value: 'all', label: 'All categories' }, ...categories.map((item) => ({ value: item.name, label: item.name, icon: item.icon }))]} />
      <div className="filter-sheet-footer"><button type="button" className="filter-trigger" onClick={() => { setSelectedMethod('all'); setSelectedCategory('all'); }}>Reset</button><Button onClick={() => setFiltersOpen(false)}>Show {transactions.length} expense{transactions.length === 1 ? '' : 's'}</Button></div>
    </div></EditorSheet>
  </div>;
}
