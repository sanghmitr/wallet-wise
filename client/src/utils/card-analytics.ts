import { endOfMonth, format, startOfMonth } from 'date-fns';
import { getCurrentBillingCycleRange, getPreviousBillingCycleRange } from '../lib/billing-cycles';
import type { Expense, PaymentMethod } from '../types/domain';

export type CardPeriod = 'current-cycle' | 'previous-cycle' | 'month' | 'custom';
export interface CardDateRange { start: string; end: string }

export function getCardDateRange(card: PaymentMethod, period: CardPeriod, month: string, custom: CardDateRange, today = new Date()): CardDateRange | null {
  if (period === 'current-cycle' || period === 'previous-cycle') {
    if (card.type !== 'credit_card' || !card.billingCycleDay) return null;
    const range = period === 'current-cycle' ? getCurrentBillingCycleRange(card.billingCycleDay, today) : getPreviousBillingCycleRange(card.billingCycleDay, today);
    return { start: range.start, end: range.end };
  }
  if (period === 'custom') return custom.start && custom.end && custom.start <= custom.end ? custom : null;
  const date = new Date(`${month}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return { start: format(startOfMonth(date), 'yyyy-MM-dd'), end: format(endOfMonth(date), 'yyyy-MM-dd') };
}

export function getPaymentExpenses(expenses: Expense[], cards: PaymentMethod[], selectedId: string, period: CardPeriod, month: string, custom: CardDateRange, today = new Date()) {
  const todayKey = format(today, 'yyyy-MM-dd');
  const ranges = new Map(cards.filter((card) => selectedId === 'all' || selectedId === card.id)
    .map((card) => [card.id, getCardDateRange(card, period, month, custom, today)]));
  return expenses.filter((expense) => {
    const range = ranges.get(expense.paymentMethodId);
    return range && expense.date >= range.start && expense.date <= range.end && expense.date <= todayKey;
  });
}

// Credit-card-only callers retain their existing scope and behavior.
export function getCardExpenses(expenses: Expense[], cards: PaymentMethod[], selectedId: string, period: CardPeriod, month: string, custom: CardDateRange, today = new Date()) {
  return getPaymentExpenses(expenses, cards.filter((method) => method.type === 'credit_card'), selectedId, period, month, custom, today);
}
