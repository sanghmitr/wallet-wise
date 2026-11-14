import { format, parseISO, subMonths } from 'date-fns';
import type { Category, Expense } from '../types/domain';

export type CategorySort = 'highest' | 'lowest' | 'name';
export function getRankedCategories(categories: Category[], expenses: Expense[], month: string, sort: CategorySort = 'highest') {
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    if (expense.date.startsWith(month)) totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount);
  }
  const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
  return categories.map((category) => ({ ...category, spent: totals.get(category.name) ?? 0, share: total > 0 ? (totals.get(category.name) ?? 0) / total * 100 : 0 }))
    .sort((left, right) => (sort === 'name' ? 0 : sort === 'highest' ? right.spent - left.spent : left.spent - right.spent) || left.name.localeCompare(right.name));
}
export function getBudgetChartSeries(expenses: Expense[], month: string) {
  return Array.from({ length: 6 }, (_, index) => {
    const date = subMonths(parseISO(`${month}-01`), 5 - index);
    const key = format(date, 'yyyy-MM');
    return { key, month: format(date, 'MMM'), value: expenses.filter((expense) => expense.date.startsWith(key)).reduce((total, expense) => total + expense.amount, 0) };
  });
}
