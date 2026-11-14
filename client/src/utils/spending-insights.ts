import { addDays, differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns';
import type { Expense } from '../types/domain';

export function getSpendingInsights(expenses: Expense[], start: Date, end: Date) {
  const duration = differenceInCalendarDays(end, start) + 1;
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const from = format(start, 'yyyy-MM-dd');
  const to = format(end, 'yyyy-MM-dd');
  const included = expenses.filter((expense) => expense.date >= from && expense.date <= to);
  const total = included.reduce((sum, expense) => sum + expense.amount, 0);
  const activeDays = new Set(included.map((expense) => expense.date)).size;
  const biggest = included.reduce<Expense | null>((best, expense) => !best || expense.amount > best.amount ? expense : best, null);
  const methodTotals = new Map<string, { id: string; name: string; value: number }>();
  for (const expense of included) {
    const current = methodTotals.get(expense.paymentMethodId);
    methodTotals.set(expense.paymentMethodId, { id: expense.paymentMethodId, name: expense.paymentMethodName, value: (current?.value ?? 0) + expense.amount });
  }
  const methods = [...methodTotals.values()].sort((a, b) => b.value - a.value);
  // Keep long custom ranges readable without dropping any expenses.
  const bucketDays = Math.max(1, Math.ceil(duration / 60));
  const series = Array.from({ length: Math.ceil(duration / bucketDays) }, (_, index) => {
    const date = addDays(startOfDay(start), index * bucketDays);
    return { key: format(date, 'yyyy-MM-dd'), label: format(date, 'd MMM'), value: 0 };
  });
  for (const expense of included) {
    const index = Math.floor(differenceInCalendarDays(parseISO(expense.date), start) / bucketDays);
    series[index].value += expense.amount;
  }
  return { total, days: duration, activeDays, average: total / duration, biggest, methods, series, bucketDays };
}
