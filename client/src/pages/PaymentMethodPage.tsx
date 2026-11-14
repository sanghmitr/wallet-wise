import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { FilterBar } from '@/components/dashboard/FilterBar';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import {
  formatBillingCycleDayLabel,
  formatBillingCycleRangeLabel,
  getBillingCycleRangeForMonth,
  getCurrentBillingCycleRange,
  getPreviousBillingCycleRange,
} from '@/lib/billing-cycles';
import {
  formatCurrency,
  formatExpenseDate,
  formatMonthLabel,
} from '@/lib/format';
import { getPaymentMethodMeta } from '@/lib/payment-methods';
import { useAppData } from '@/store/AppDataContext';
import type { DashboardPreset, DashboardRangeMode } from '@/types/domain';
import {
  filterExpensesByCategory,
  filterExpensesByDateRange,
  filterExpensesByMonth,
  filterExpensesByPaymentMethod,
  filterExpensesByPreset,
  getSortedExpenses,
  sumExpenses,
} from '@/utils/analytics';

type BillingCycleView = 'standard' | 'current' | 'previous' | 'month';

export function PaymentMethodPage() {
  const navigate = useNavigate();
  const { paymentMethodId = '' } = useParams();
  const {
    expenses,
    categories,
    paymentMethods,
    settings,
    openCreateExpense,
    openEditExpense,
    deleteExpense,
  } = useAppData();

  const paymentMethod = paymentMethods.find((item) => item.id === paymentMethodId);
  const [rangeMode, setRangeMode] = useState<DashboardRangeMode>('preset');
  const [preset, setPreset] = useState<DashboardPreset>('this-month');
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | 'all'>('all');
  const [billingCycleView, setBillingCycleView] =
    useState<BillingCycleView>('standard');
  const [billingCycleMonth, setBillingCycleMonth] = useState(
    format(new Date(), 'yyyy-MM'),
  );

  const paymentMethodExpenses = useMemo(
    () => filterExpensesByPaymentMethod(expenses, paymentMethodId),
    [expenses, paymentMethodId],
  );
  const isCreditCard = paymentMethod?.type === 'credit_card';
  const hasBillingCycle =
    isCreditCard && Boolean(paymentMethod?.billingCycleDay);
  const billingCycleRange =
    hasBillingCycle && paymentMethod?.billingCycleDay
      ? billingCycleView === 'current'
        ? getCurrentBillingCycleRange(paymentMethod.billingCycleDay)
        : billingCycleView === 'previous'
          ? getPreviousBillingCycleRange(paymentMethod.billingCycleDay)
          : billingCycleView === 'month'
            ? getBillingCycleRangeForMonth(
                paymentMethod.billingCycleDay,
                billingCycleMonth,
              )
            : null
      : null;

  const dateFilteredExpenses = useMemo(() => {
    if (billingCycleRange) {
      return filterExpensesByDateRange(
        paymentMethodExpenses,
        billingCycleRange.start,
        billingCycleRange.end,
      );
    }

    if (rangeMode === 'month') {
      return filterExpensesByMonth(paymentMethodExpenses, selectedMonth);
    }

    if (rangeMode === 'custom') {
      return filterExpensesByDateRange(
        paymentMethodExpenses,
        startDate || undefined,
        endDate || undefined,
      );
    }

    return filterExpensesByPreset(paymentMethodExpenses, preset);
  }, [
    endDate,
    paymentMethodExpenses,
    preset,
    rangeMode,
    selectedMonth,
    startDate,
    billingCycleRange,
  ]);

  const visibleCategories = useMemo(() => {
    const categoryNames = new Set(paymentMethodExpenses.map((expense) => expense.category));

    return categories.filter((category) => categoryNames.has(category.name));
  }, [categories, paymentMethodExpenses]);

  const filteredExpenses = useMemo(
    () => filterExpensesByCategory(dateFilteredExpenses, selectedCategory),
    [dateFilteredExpenses, selectedCategory],
  );

  const transactions = useMemo(
    () => getSortedExpenses(filteredExpenses),
    [filteredExpenses],
  );
  const latestExpense = useMemo(
    () => getSortedExpenses(paymentMethodExpenses)[0] ?? null,
    [paymentMethodExpenses],
  );

  if (!paymentMethod) {
    return (
      <EmptyState
        title="Payment method not found"
        description="This payment method may have been deleted or is not available for the current account."
        actionLabel="Back to Payments"
        onAction={() => navigate('/payments')}
      />
    );
  }

  const activePaymentMethod = paymentMethod;
  const meta = getPaymentMethodMeta(activePaymentMethod.type);
  const totalSpent = sumExpenses(filteredExpenses);

  function handleRangeModeChange(mode: DashboardRangeMode) {
    setRangeMode(mode);

    if (mode === 'month' && !selectedMonth) {
      setSelectedMonth(format(new Date(), 'yyyy-MM'));
    }
  }

  function getTransactionDescription() {
    const categoryText =
      selectedCategory === 'all' ? '' : ` in ${selectedCategory}`;

    if (billingCycleRange) {
      return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} in the billing cycle from ${billingCycleRange.start} to ${billingCycleRange.end}.`;
    }

    if (rangeMode === 'month') {
      return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} in ${formatMonthLabel(
        selectedMonth,
      )}.`;
    }

    if (rangeMode === 'custom') {
      if (startDate && endDate) {
        return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} from ${startDate} to ${endDate}.`;
      }

      if (startDate) {
        return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} from ${startDate} onward.`;
      }

      if (endDate) {
        return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} up to ${endDate}.`;
      }
    }

    if (preset === 'last-30-days') {
      return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} from the last 30 days.`;
    }

    if (preset === 'all-time') {
      return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} across all recorded time.`;
    }

    return `Showing ${transactions.length} transactions for ${activePaymentMethod.name}${categoryText} this month.`;
  }

  return (
    <div className="space-y-5 animate-float-in">
      <header className="space-y-4">
        <Link
          to="/payments"
          className="inline-flex items-center gap-2 rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-on-surface transition hover:bg-surface-container"
        >
          <MaterialIcon name="arrow_back" className="text-[18px]" />
          Back to Payments
        </Link>

        {isCreditCard && <Link to={`/payments?method=${encodeURIComponent(activePaymentMethod.id)}&view=analytics`} className="choice-chip"><MaterialIcon name="credit_card" />Card analytics →</Link>}
        <div>
          <div className="flex items-center gap-3"><MaterialIcon name={meta.icon} className="text-[24px] text-primary" /><h1 className="text-2xl font-semibold">{activePaymentMethod.name}</h1></div>
          <p className="mt-2 text-sm text-on-surface-variant">{meta.label}{latestExpense ? ` · Last used ${formatExpenseDate(latestExpense.date)}` : ' · No expenses yet'}</p>
          <p className="mt-4 text-3xl font-semibold tabular-nums">{formatCurrency(totalSpent, settings.currency)}</p>
          <p className="mt-1 text-xs text-on-surface-variant">Spending in selected range</p>
        </div>
      </header>

      {isCreditCard ? (
        <Card className="bg-surface-container-low">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                  Billing Cycle View
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-on-surface">
                  Review statement windows
                </h2>
                <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                  Use standard filters for calendar ranges, or switch to billing-cycle
                  mode to see spend the way your card statement closes.
                </p>
              </div>
              {hasBillingCycle ? (
                <div className="rounded-[1.25rem] bg-surface-container-lowest px-4 py-3 text-sm font-semibold text-on-surface">
                  Closes every {formatBillingCycleDayLabel(activePaymentMethod.billingCycleDay!)}
                </div>
              ) : (
                <Link
                  to="/payments"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-on-primary shadow-ambient"
                >
                  <MaterialIcon name="edit" className="text-[18px]" />
                  Set Billing Cycle
                </Link>
              )}
            </div>

            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {[
                { label: 'Standard Filters', value: 'standard' },
                { label: 'Current Cycle', value: 'current' },
                { label: 'Previous Cycle', value: 'previous' },
                { label: 'Billing Month', value: 'month' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setBillingCycleView(item.value as BillingCycleView)}
                  disabled={!hasBillingCycle && item.value !== 'standard'}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                    billingCycleView === item.value
                      ? 'bg-primary text-on-primary shadow-ambient'
                      : 'bg-surface-container-lowest text-on-surface-variant'
                  } ${!hasBillingCycle && item.value !== 'standard' ? 'cursor-not-allowed opacity-45' : ''}`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {billingCycleView === 'month' && hasBillingCycle ? (
              <label className="flex max-w-[220px] flex-col gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-on-surface-variant">
                  Billing Cycle Month
                </span>
                <input
                  type="month"
                  value={billingCycleMonth}
                  max={format(new Date(), 'yyyy-MM')}
                  onChange={(event) => setBillingCycleMonth(event.target.value)}
                  className="rounded-[1rem] border-none bg-surface-container-lowest px-4 py-3 text-sm font-medium text-on-surface outline-none"
                />
              </label>
            ) : null}

            {billingCycleRange ? (
              <div className="rounded-[1.25rem] bg-surface-container-lowest px-4 py-3">
                <p className="text-sm font-semibold text-on-surface">
                  Active cycle: {formatBillingCycleRangeLabel(billingCycleRange)}
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Transactions are being filtered from {billingCycleRange.start} to{' '}
                  {billingCycleRange.end}.
                </p>
              </div>
            ) : !hasBillingCycle ? (
              <div className="rounded-[1.25rem] bg-surface-container-lowest px-4 py-3">
                <p className="text-sm font-semibold text-on-surface">
                  Billing cycle is not configured yet
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Set a billing cycle day for this credit card in Payments, then you can
                  view transactions by current cycle, previous cycle, or billing month.
                </p>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {billingCycleView === 'standard' ? (
        <FilterBar
          rangeMode={rangeMode}
          preset={preset}
          selectedMonth={selectedMonth}
          startDate={startDate}
          endDate={endDate}
          paymentMethods={[]}
          categories={visibleCategories}
          paymentMethodId={activePaymentMethod.id}
          selectedCategory={selectedCategory}
          onRangeModeChange={handleRangeModeChange}
          onPresetChange={setPreset}
          onSelectedMonthChange={setSelectedMonth}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          onPaymentMethodChange={() => undefined}
          onCategoryChange={setSelectedCategory}
          showPaymentMethodFilter={false}
          paymentMethodLabel={activePaymentMethod.name}
          showCategoryFilter={visibleCategories.length > 0}
        />
      ) : (
        <Card className="bg-surface-container-low">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-on-surface-variant">
                Filters
              </p>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                Billing-cycle view is active, so calendar month and custom date filters are paused.
              </p>
            </div>

            {visibleCategories.length ? (
              <div className="min-w-0">
                <ChoiceChips label="Filter by category" value={selectedCategory} onChange={setSelectedCategory}
                  options={[{ value: 'all', label: 'All categories' }, ...visibleCategories.map((category) => ({ value: category.name, label: category.name, icon: category.icon }))]} />
              </div>
            ) : null}
          </div>
        </Card>
      )}

      {!paymentMethodExpenses.length ? (
        <EmptyState
          title="No transactions for this payment method yet"
          description="Create an expense with this card or payment mode to start seeing its dedicated history here."
          actionLabel="Add expense"
          onAction={openCreateExpense}
        />
      ) : (
        <RecentTransactions
          expenses={transactions}
          title={`${activePaymentMethod.name} Transactions`}
          description={getTransactionDescription()}
          onEdit={openEditExpense}
          onDelete={(expenseId) =>
            void deleteExpense(expenseId).catch(() =>
              toast.error('Unable to delete transaction.'),
            )
          }
        />
      )}
    </div>
  );
}
