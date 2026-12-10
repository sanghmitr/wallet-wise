import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format, parseISO, subMonths } from 'date-fns';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ViewTransition } from '@/components/ui/ViewTransition';
import { EditorSheet } from '@/components/ui/EditorSheet';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { RowActionMenu } from '@/components/ui/RowActionMenu';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import { CategoryPieChart } from '@/components/charts/CategoryPieChart';
import { formatCurrency, formatMonthLabel } from '@/lib/format';
import { formatBillingCycleDayLabel, getNextBillingCycleCloseDate } from '@/lib/billing-cycles';
import { useAppData } from '@/store/AppDataContext';
import { getCardDateRange, getPaymentExpenses, type CardPeriod } from '@/utils/card-analytics';
import { getCategoryTotals, getSortedExpenses, sumExpenses } from '@/utils/analytics';
import { getPaymentMethodMeta, paymentMethodOptions } from '@/lib/payment-methods';
import type { PaymentMethod, PaymentSource } from '@/types/domain';

const periods = [{ value: 'month', label: 'Month' }, { value: 'current-cycle', label: 'Current cycle' }, { value: 'previous-cycle', label: 'Previous cycle' }, { value: 'custom', label: 'Custom dates' }];
const views = [{ value: 'methods', label: 'Methods' }, { value: 'activity', label: 'Activity' }];

export function PaymentsPage() {
  const { expenses, paymentMethods: methods, settings, categories, savePaymentMethod, deletePaymentMethod, canPerformServerActions, openCreateExpense, openEditExpense, deleteExpense } = useAppData();
  const [params, setParams] = useSearchParams();
  const requestedId = params.get('method') ?? params.get('card') ?? 'all';
  const selectedId = methods.some((method) => method.id === requestedId) ? requestedId : 'all';
  const selectedMethod = methods.find((method) => method.id === selectedId);
  const requestedView = params.get('view');
  const view = ['activity', 'analytics', 'transactions'].includes(requestedView ?? '') || requestedId !== 'all' && !requestedView ? 'activity' : 'methods';
  const [periodChoice, setPeriod] = useState<CardPeriod>('month');
  const period = selectedMethod?.type !== 'credit_card' && (periodChoice === 'current-cycle' || periodChoice === 'previous-cycle') ? 'month' : periodChoice;
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [customStart, setCustomStart] = useState(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [category, setCategory] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [methodType, setMethodType] = useState<PaymentSource>('credit_card');
  const [name, setName] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [saving, setSaving] = useState(false);
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const currentMonth = format(new Date(), 'yyyy-MM');
  const custom = { start: customStart, end: customEnd };
  const usingCycles = period === 'current-cycle' || period === 'previous-cycle';
  const visibleExpenses = getPaymentExpenses(expenses, methods, selectedId, period, month, custom).filter((expense) => category === 'all' || expense.category === category);
  const total = sumExpenses(visibleExpenses);
  const range = selectedMethod ? getCardDateRange(selectedMethod, period, month, custom) : null;
  const missingCycle = usingCycles && !selectedMethod?.billingCycleDay;
  const invalidCustom = period === 'custom' && (!customStart || !customEnd || customStart > customEnd);
  const unavailable = missingCycle || invalidCustom;
  const filterCount = Number(category !== 'all') + Number(period !== 'month');
  const categoryTotals = getCategoryTotals(visibleExpenses).map((item) => {
    const record = categories.find((category) => category.name === item.name);
    return { ...item, id: item.name, icon: record?.icon ?? 'category', color: record?.color ?? '#4f55f1' };
  });
  const monthExpenses = expenses.filter((expense) => expense.date.startsWith(currentMonth) && expense.date <= todayKey && methods.some((method) => method.id === expense.paymentMethodId));
  const periodLabel = period === 'month' ? formatMonthLabel(month) : invalidCustom ? 'Choose dates' : range ? `${format(parseISO(range.start), 'd MMM')} – ${format(parseISO(range.end), 'd MMM')}` : periods.find((item) => item.value === period)?.label;

  function setView(value: string) {
    setParams((current) => { const next = new URLSearchParams(current); next.set('view', value); return next; });
  }
  function selectMethod(id: string) {
    if (methods.find((method) => method.id === id)?.type !== 'credit_card') setPeriod('month');
    setParams((current) => { const next = new URLSearchParams(current); next.delete('card'); if (id === 'all') next.delete('method'); else next.set('method', id); return next; });
  }
  function openEditor(method?: PaymentMethod) {
    setEditing(method ?? null); setMethodType(method?.type ?? 'credit_card'); setName(method?.name ?? ''); setClosingDay(method?.billingCycleDay?.toString() ?? ''); setEditorOpen(true);
  }
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      const saved = await savePaymentMethod({ name: name.trim(), type: methodType, billingCycleDay: methodType === 'credit_card' && closingDay ? Number(closingDay) : null }, editing?.id);
      if (saved) setEditorOpen(false);
    } finally { setSaving(false); }
  }

  return <div className="workspace-screen">
    <header className="budget-page-header"><h1>Payments</h1>{methods.length > 0 && <button type="button" className="budget-add" onClick={() => openEditor()} disabled={!canPerformServerActions}><MaterialIcon name="add" className="text-[18px]" />Add method</button>}</header>
    {!methods.length ? <Card className="space-y-3"><MaterialIcon name="account_balance_wallet" className="text-[28px] text-primary" /><h2 className="section-title">How do you pay?</h2><p className="text-sm leading-6 text-on-surface-variant">Add a card, UPI account or cash wallet to organize your expenses.</p><Button onClick={() => openEditor()} disabled={!canPerformServerActions}>Add payment method</Button><p className="text-xs text-on-surface-variant">Nicknames only. No bank connection needed.</p></Card> : <>
      <SegmentedControl label="Payment views" value={view} options={views} onChange={setView} panelId="payment-view" />
      {view !== 'methods' && <>
        {methods.length > 1 && <ChoiceChips label="Payment method" hideLabel value={selectedId} onChange={selectMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((method) => ({ value: method.id, label: method.name, icon: getPaymentMethodMeta(method.type).icon }))]} />}
        <div className="workspace-toolbar">
          {period === 'month' ? <label className="inline-month"><span className="sr-only">Month</span><input aria-label="Month" type="month" value={month} max={currentMonth} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} /></label> : <button type="button" className="period-trigger" onClick={() => setFiltersOpen(true)}><MaterialIcon name="calendar_month" className="text-[18px]" /><span>{periodLabel}</span><MaterialIcon name="expand_more" className="text-[18px]" /></button>}
          <button type="button" className="filter-trigger" onClick={() => setFiltersOpen(true)}><MaterialIcon name="tune" className="text-[19px]" />Filters{filterCount > 0 && <span>{filterCount}</span>}</button>
        </div>
        {filterCount > 0 && <div className="active-filters">{period !== 'month' && <button type="button" onClick={() => setPeriod('month')} aria-label="Reset period to month">{periods.find((item) => item.value === period)?.label}<MaterialIcon name="close" className="text-[16px]" /></button>}{category !== 'all' && <button type="button" onClick={() => setCategory('all')} aria-label={`Remove ${category} filter`}>{category}<MaterialIcon name="close" className="text-[16px]" /></button>}<button type="button" className="clear-filters" onClick={() => { setPeriod('month'); setCategory('all'); }}>Clear all</button></div>}
      </>}
      <ViewTransition viewKey={view} id="payment-view" labelledBy={`payment-view-tab-${view}`} className="workspace-stack">
        {view === 'methods' ? <>
          <section className="spending-summary payment-summary" aria-label="Payment spending this month"><div className="summary-head"><span>This month</span><span>{methods.length} method{methods.length === 1 ? '' : 's'}</span></div><p className="summary-amount">{formatCurrency(sumExpenses(monthExpenses), settings.currency)}</p><p className="summary-footnote">Logged expenses across your payment methods</p></section>
          <section aria-label="Payment methods"><div className="budget-category-list">{methods.map((method) => {
            const count = expenses.filter((expense) => expense.paymentMethodId === method.id).length;
            const methodSpent = sumExpenses(monthExpenses.filter((expense) => expense.paymentMethodId === method.id));
            return <div className="payment-method-row" key={method.id}>
              <button type="button" className="payment-method-main" onClick={() => { setParams({ method: method.id, view: 'activity' }); setPeriod('month'); setCategory('all'); }} aria-label={`View ${method.name} spending`}>
                <span className="budget-category-icon bg-primary-container text-primary"><MaterialIcon name={getPaymentMethodMeta(method.type).icon} className="text-[21px]" /></span>
                <span className="min-w-0"><span className="budget-category-line"><span className="truncate">{method.name}</span><span className="budget-row-amount">{formatCurrency(methodSpent, settings.currency)}</span></span><span className="payment-method-meta">{getPaymentMethodMeta(method.type).label}{method.type === 'credit_card' ? method.billingCycleDay ? ` · Closes ${formatBillingCycleDayLabel(method.billingCycleDay)}` : ' · No closing day' : ''}</span></span>
              </button>
              <RowActionMenu label={`Actions for ${method.name}`}>
                {(closeMenu) => (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        openEditor(method);
                      }}
                      disabled={!canPerformServerActions}
                    >
                      <MaterialIcon name="edit" className="text-[18px]" />
                      Edit method
                    </button>
                    <button
                      type="button"
                      className="text-error disabled:opacity-40"
                      disabled={count > 0 || !canPerformServerActions}
                      onClick={() => {
                        closeMenu();
                        void deletePaymentMethod(method.id);
                      }}
                    >
                      <MaterialIcon name="delete" className="text-[18px]" />
                      Delete method
                    </button>
                    {count > 0 && (
                      <p className="px-3 pb-2 text-[11px] leading-4 text-on-surface-variant">
                        Used in expenses; cannot be deleted.
                      </p>
                    )}
                  </>
                )}
              </RowActionMenu>
            </div>;
          })}</div></section>
        </> : <>
          <section className="spending-summary payment-summary" aria-label="Selected payment spending">
            <div className="summary-head"><span className="truncate">{selectedMethod?.name ?? (methods.length === 1 ? methods[0].name : 'All methods')}</span><span>{visibleExpenses.length} expense{visibleExpenses.length === 1 ? '' : 's'}</span></div>
            <p className="summary-amount" key={`${total}-${selectedId}`}>{unavailable ? '—' : formatCurrency(total, settings.currency)}</p>
            <p className="summary-footnote">{selectedMethod?.type === 'credit_card' ? 'Logged expenses · not a statement balance' : 'Logged expenses through today'}</p>
            {selectedMethod?.type === 'credit_card' && <button type="button" className="payment-cycle" disabled={!canPerformServerActions} onClick={() => openEditor(selectedMethod)}><MaterialIcon name="event" className="text-[18px]" /><span>{selectedMethod.billingCycleDay ? `Next statement closes ${format(getNextBillingCycleCloseDate(selectedMethod.billingCycleDay), 'd MMM')}` : 'Add statement closing day'}</span><MaterialIcon name="chevron_right" className="text-[18px]" /></button>}
          </section>
          {missingCycle && <div role="status" className="budget-empty text-sm">Add this card’s closing day to see billing-cycle spending.<button type="button" className="budget-text-action" disabled={!canPerformServerActions} onClick={() => openEditor(selectedMethod)}>Set closing day →</button></div>}
          {invalidCustom && <p role="alert" className="text-sm text-error">Choose a valid start and end date.</p>}
          {!unavailable && <CategoryPieChart data={categoryTotals} onSelect={setCategory} />}
          <section><div className="budget-section-heading"><h2>Transactions</h2><span className="section-caption">{visibleExpenses.length} matching</span></div><RecentTransactions compact expenses={getSortedExpenses(visibleExpenses)} description="Expenses for the selected payment method, period and category." onEdit={openEditExpense} onDelete={(id) => void deleteExpense(id)} /></section>{!visibleExpenses.length && !unavailable && <Button variant="secondary" onClick={openCreateExpense}>Add expense</Button>}
        </>}
      </ViewTransition>
    </>}
    <EditorSheet open={filtersOpen} title="Spending filters" onClose={() => setFiltersOpen(false)}><div className="space-y-5">
      <ChoiceChips label="Period" wrap value={period} onChange={(value) => setPeriod(value as CardPeriod)} options={selectedMethod?.type === 'credit_card' ? periods : periods.filter((item) => item.value === 'month' || item.value === 'custom')} />
      {period === 'month' && <label className="block space-y-2 text-sm"><span>Month</span><input aria-label="Filter month" type="month" className="ledger-input" value={month} max={currentMonth} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} /></label>}
      {period === 'custom' && <div className="date-fields"><label>From<input type="date" className="ledger-input" value={customStart} max={customEnd || todayKey} onChange={(event) => setCustomStart(event.target.value)} /></label><label>To<input type="date" className="ledger-input" value={customEnd} min={customStart || undefined} max={todayKey} onChange={(event) => setCustomEnd(event.target.value)} /></label></div>}
      {invalidCustom && <p role="alert" className="text-sm text-error">Choose a valid start and end date.</p>}
      <ChoiceChips label="Category" wrap value={category} onChange={setCategory} options={[{ value: 'all', label: 'All categories' }, ...categories.map((item) => ({ value: item.name, label: item.name, icon: item.icon }))]} />
      <div className="filter-sheet-footer"><button type="button" className="filter-trigger" onClick={() => { setPeriod('month'); setCategory('all'); }}>Reset</button><Button onClick={() => setFiltersOpen(false)} disabled={invalidCustom}>Show expenses</Button></div>
    </div></EditorSheet>
    <EditorSheet open={editorOpen} title={editing ? 'Edit payment method' : 'Add payment method'} onClose={() => { if (!saving) setEditorOpen(false); }}>
      <form className="space-y-5" onSubmit={handleSave}>
        <ChoiceChips label="Type" value={methodType} wrap disabled={saving} options={paymentMethodOptions.map((option) => ({ value: option.value, label: option.label, icon: option.icon }))} onChange={(value) => { setMethodType(value as PaymentSource); if (value !== 'credit_card') setClosingDay(''); }} />
        <label className="block space-y-2 text-sm"><span>Name</span><input className="ledger-input" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder={methodType === 'upi' ? 'e.g. Personal UPI' : methodType === 'cash' ? 'e.g. Cash wallet' : 'e.g. HDFC Millennia'} disabled={saving} /></label>
        {methodType === 'credit_card' && <label className="block space-y-2 text-sm"><span>Statement closing day <span className="text-on-surface-variant">(optional)</span></span><input type="number" inputMode="numeric" min={1} max={28} step={1} className="ledger-input" value={closingDay} onChange={(event) => setClosingDay(event.target.value)} placeholder="1–28" disabled={saving} /><span className="block text-xs leading-5 text-on-surface-variant">The day your statement closes. Enables billing-cycle filters.</span></label>}
        <p className="text-xs text-on-surface-variant">Use a nickname only. Do not enter a card number.</p>
        <Button type="submit" className="w-full" disabled={saving || !canPerformServerActions}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add payment method'}</Button>
      </form>
    </EditorSheet>
  </div>;
}
