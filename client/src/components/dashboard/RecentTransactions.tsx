import { useDeferredValue, useMemo, useState } from 'react';
import type { Expense } from '@/types/domain';
import { formatCurrency, formatExpenseDate } from '@/lib/format';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { Card } from '@/components/ui/Card';
import { RowActionMenu } from '@/components/ui/RowActionMenu';
import { useAppData } from '@/store/AppDataContext';
import { sumExpenses } from '@/utils/analytics';
import { motion, useReducedMotion } from 'framer-motion';

function hexToRgba(hex: string, alpha: number) {
  const normalized = hex.replace('#', '');

  if (normalized.length !== 6) {
    return `rgba(95, 94, 94, ${alpha})`;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

interface RecentTransactionsProps {
  expenses: Expense[];
  title?: string;
  description?: string;
  summaryLabel?: string;
  compact?: boolean;
  onEdit: (expense: Expense) => void;
  onDelete: (expenseId: string) => void;
}

interface TransactionGroup {
  date: string;
  total: number;
  count: number;
  expenses: Expense[];
}

function matchesSearch(expense: Expense, query: string) {
  const normalizedQuery = query.trim().toLocaleLowerCase();

  if (!normalizedQuery) {
    return true;
  }

  const searchableText = [
    expense.category,
    expense.note ?? '',
    expense.merchant ?? '',
    expense.paymentMethodName,
    expense.amount.toString(),
    expense.amount.toFixed(2),
  ]
    .join(' ')
    .toLocaleLowerCase();

  if (searchableText.includes(normalizedQuery)) {
    return true;
  }

  const numericQuery = normalizedQuery.replace(/[^\d.]/g, '');

  if (!numericQuery) {
    return false;
  }

  return [expense.amount.toString(), expense.amount.toFixed(2)].some((value) =>
    value.includes(numericQuery),
  );
}

export function RecentTransactions({
  expenses,
  title = 'Transactions',
  description = 'All expenses matching the selected filters.',
  summaryLabel,
  compact = false,
  onEdit,
  onDelete,
}: RecentTransactionsProps) {
  const { settings, categories } = useAppData();
  const reducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const visibleExpenses = useMemo(
    () =>
      expenses.filter(
        (expense) =>
          Boolean(expense?.id) && matchesSearch(expense, deferredSearchQuery),
      ),
    [deferredSearchQuery, expenses],
  );
  const displayedSummaryValue =
    summaryLabel && visibleExpenses.length
      ? formatCurrency(sumExpenses(visibleExpenses), settings.currency)
      : summaryLabel
        ? formatCurrency(0, settings.currency)
        : null;
  const groupedExpenses = useMemo(() => {
    const groups = new Map<string, Expense[]>();

    visibleExpenses.forEach((expense) => {
      const current = groups.get(expense.date) ?? [];
      current.push(expense);
      groups.set(expense.date, current);
    });

    return Array.from(groups.entries()).map(([date, dateExpenses]) => ({
      date,
      total: sumExpenses(dateExpenses),
      count: dateExpenses.length,
      expenses: dateExpenses,
    })) satisfies TransactionGroup[];
  }, [visibleExpenses]);

  return (
    <Card className={`transaction-ledger p-0 sm:p-0 md:p-0 ${compact ? 'ledger-compact' : ''}`}>
      <div className="ledger-toolbar">
        {(!compact || summaryLabel) && <div className="flex items-baseline justify-between gap-3">
          <h3 className={compact ? 'text-xs text-on-surface-variant' : 'text-base font-semibold'}>{compact ? summaryLabel : title}</h3>
          {summaryLabel && <p className="text-sm font-semibold tabular-nums">{!compact && <span className="mr-2 text-xs font-normal text-on-surface-variant">Total</span>}{displayedSummaryValue}</p>}
        </div>}
        <p className="sr-only">{description}</p>
        <label className="ledger-search">
          <MaterialIcon name="search" className="text-[20px] text-on-surface-variant" />
          <span className="sr-only">Search transactions</span>
          <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search expenses" className="min-w-0 flex-1 bg-transparent text-base outline-none" />
          {searchQuery && <button type="button" className="ledger-icon-button" aria-label="Clear transaction search" onClick={() => setSearchQuery('')}><MaterialIcon name="close" className="text-[18px]" /></button>}
        </label>
      </div>
      {!visibleExpenses.length ? <p role="status" className="px-4 py-8 text-center text-sm text-on-surface-variant">{searchQuery.trim() ? 'No expenses match your search.' : 'No expenses match these filters.'}</p> : (
        <div>
          {groupedExpenses.map((group, index) => (
            <motion.section key={group.date} className="ledger-day" aria-label={formatExpenseDate(group.date)} initial={reducedMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : .18, delay: reducedMotion ? 0 : Math.min(index, 3) * .035 }}>
              <div className="ledger-date">
                <h4>{formatExpenseDate(group.date)}</h4>
                {group.count > 1 && <span>{group.count} expenses · {formatCurrency(group.total, settings.currency)}</span>}
              </div>
              {group.expenses.map((expense) => {
                const category = categories.find((item) => item.name === expense.category);
                return (
                  <div key={expense.id} className="ledger-row">
                    <button type="button" className="ledger-entry" onClick={() => onEdit(expense)} aria-label={`Edit ${expense.note || expense.merchant || expense.category}, ${formatCurrency(expense.amount, settings.currency)}`}>
                      <span className="ledger-category-icon" style={{ backgroundColor: hexToRgba(category?.color ?? '#7a8799', 0.12) }}><MaterialIcon name={category?.icon || 'receipt_long'} className="text-[19px]" /></span>
                      <span className="min-w-0 text-left">
                        <span className="block truncate text-sm font-semibold">{expense.note || expense.merchant || expense.category}</span>
                        <span className="mt-1 block truncate text-xs text-on-surface-variant">{expense.category} · {expense.paymentMethodName}</span>
                      </span>
                      <span className="ledger-amount">{formatCurrency(expense.amount, settings.currency)}</span>
                    </button>
                    <RowActionMenu
                      label={`Actions for ${expense.note || expense.merchant || expense.category}`}
                    >
                      {(closeMenu) => (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              closeMenu();
                              onEdit(expense);
                            }}
                          >
                            <MaterialIcon name="edit" className="text-[18px]" />
                            Edit expense
                          </button>
                          <button
                            type="button"
                            className="text-error"
                            onClick={() => {
                              closeMenu();
                              onDelete(expense.id);
                            }}
                          >
                            <MaterialIcon name="delete" className="text-[18px]" />
                            Delete expense
                          </button>
                        </>
                      )}
                    </RowActionMenu>
                  </div>
                );
              })}
            </motion.section>
          ))}
        </div>
      )}
    </Card>
  );
}
