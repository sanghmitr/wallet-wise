import { differenceInCalendarDays, endOfMonth, format, parseISO } from 'date-fns';
import type { Budget, Category, CurrencyCode, Expense } from '../../types/domain.js';
import type { Plan, Scope } from './chat-plan.js';
import { normalize } from './chat-plan.js';
export const cents = (value: number) => Math.round(value * 100);
export const sum = (expenses: Expense[]) => expenses.reduce((total, expense) => total + cents(expense.amount), 0) / 100;
export function money(value: number, currency: CurrencyCode) {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
}
export function withinScope(expense: Expense, scope: Scope) {
  return (!scope.start || expense.date >= scope.start) && (!scope.end || expense.date <= scope.end);
}
export function filterExpenses(expenses: Expense[], plan: Plan, scope: Scope, paymentMethodId?: string) {
  const { category, source, merchant, minAmount, maxAmount, minExclusive, maxExclusive } = plan.filters;
  return expenses.filter((expense) => withinScope(expense, scope) &&
    (!category || normalize(expense.category) === normalize(category)) &&
    (!paymentMethodId || expense.paymentMethodId === paymentMethodId) &&
    (!source || expense.source === source) &&
    (!merchant || normalize(expense.merchant || expense.note || '').includes(normalize(merchant))) &&
    (minAmount === null || (minExclusive ? cents(expense.amount) > cents(minAmount) : cents(expense.amount) >= cents(minAmount))) &&
    (maxAmount === null || (maxExclusive ? cents(expense.amount) < cents(maxAmount) : cents(expense.amount) <= cents(maxAmount))));
}
export function summarize(expenses: Expense[]) {
  const categories = breakdown(expenses, 'category');
  return { count: expenses.length, total: sum(expenses), topCategory: categories[0]?.label || null };
}
export function breakdown(expenses: Expense[], groupBy: Plan['groupBy']) {
  const groups = new Map<string, {
    key: string;
    label: string;
    totalCents: number;
    count: number;
  }>();
  for (const expense of expenses) {
    const label = groupBy === 'merchant' ? expense.merchant || 'Unspecified merchant' : groupBy === 'paymentMethod' ? expense.paymentMethodName : groupBy === 'day' ? expense.date : expense.category;
    const key = groupBy === 'paymentMethod' ? expense.paymentMethodId : normalize(label);
    const group = groups.get(key) || { key, label, totalCents: 0, count: 0 };
    group.totalCents += cents(expense.amount);
    group.count++;
    groups.set(key, group);
  }
  const totalCents = cents(sum(expenses));
  return [...groups.values()].map(({ totalCents: amount, ...group }) => ({ ...group, total: amount / 100, percentage: totalCents ? Math.round(amount / totalCents * 10000) / 100 : 0 }))
    .sort((a, b) => groupBy === 'day' ? a.label.localeCompare(b.label) : b.total - a.total || a.label.localeCompare(b.label));
}
export function compare(expenses: Expense[], previous: Expense[], groupBy: Plan['groupBy']) {
  const current = summarize(expenses), baseline = summarize(previous);
  const difference = (cents(current.total) - cents(baseline.total)) / 100;
  const currentGroups = breakdown(expenses, groupBy), previousGroups = breakdown(previous, groupBy);
  const groups = new Map([...currentGroups, ...previousGroups].map((group) => [group.key, group.label]));
  const changes = [...groups].map(([key, label]) => {
    const currentTotal = currentGroups.find((group) => group.key === key)?.total || 0;
    const previousTotal = previousGroups.find((group) => group.key === key)?.total || 0;
    return { key, label, current: currentTotal, previous: previousTotal, difference: (cents(currentTotal) - cents(previousTotal)) / 100 };
  }).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference) || a.label.localeCompare(b.label));
  return { current, previous: baseline, difference, percentage: baseline.total ? Math.round(difference / baseline.total * 10000) / 100 : null, changes };
}
export function budgetMonth(scope: Scope) {
  if (!scope.start || !scope.end || scope.start.slice(0, 7) !== scope.end.slice(0, 7))
    return null;
  return scope.start.slice(0, 7);
}
export function budgetStatuses(expenses: Expense[], budgets: Budget[], categories: Category[], month: string, today: string) {
  const tracked = new Set(categories.filter((category) => category.includeInMonthlyBudget).map((category) => normalize(category.name)));
  const start = `${month}-01`;
  const end = month === today.slice(0, 7) ? today : format(endOfMonth(parseISO(start)), 'yyyy-MM-dd');
  return budgets.filter((budget) => budget.month === month && tracked.has(normalize(budget.category))).map((budget) => {
    // Monthly budgets always use the complete month's ledger, independently of card/merchant/amount filters.
    const spent = sum(expenses.filter((expense) => expense.date >= start && expense.date <= end && normalize(expense.category) === normalize(budget.category)));
    const remaining = (cents(budget.limit) - cents(spent)) / 100;
    return { category: budget.category, month, spent, limit: budget.limit, remaining, usage: budget.limit > 0 ? spent / budget.limit : null, status: spent > budget.limit ? 'over' : budget.limit > 0 && spent / budget.limit >= .8 ? 'near' : 'within' };
  }).sort((a, b) => (b.usage ?? (b.spent ? Infinity : 0)) - (a.usage ?? (a.spent ? Infinity : 0)) || a.category.localeCompare(b.category));
}
export function summarizeBudgets(budgets: ReturnType<typeof budgetStatuses>, month: string, today: string) {
  const limit = budgets.reduce((total, budget) => total + cents(budget.limit), 0) / 100;
  const spent = budgets.reduce((total, budget) => total + cents(budget.spent), 0) / 100;
  const remaining = (cents(limit) - cents(spent)) / 100;
  const daysRemaining = month === today.slice(0, 7) ? differenceInCalendarDays(endOfMonth(parseISO(today)), parseISO(today)) + 1 : null;
  return { limit, spent, remaining, daysRemaining, dailyAllowance: daysRemaining ? Math.floor(Math.max(cents(remaining), 0) / daysRemaining) / 100 : null };
}
