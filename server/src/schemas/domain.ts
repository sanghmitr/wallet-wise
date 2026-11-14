import { z } from 'zod';
import { isoDateSchema } from './validation.js';

export const expenseInputSchema = z.object({
  amount: z.number().finite().positive().refine((amount) => Number.isSafeInteger(Math.round(amount * 100)) && Math.abs(amount * 100 - Math.round(amount * 100)) < 0.000001, 'Use an amount with at most two decimal places.'),
  category: z.string().min(1),
  paymentMethodId: z.string().min(1),
  paymentMethodName: z.string().min(1),
  source: z.enum(['credit_card', 'debit_card', 'upi', 'cash']),
  date: isoDateSchema,
  note: z.string().max(120).optional(),
  merchant: z.string().max(80).optional(),
});

export const paymentMethodInputSchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(['credit_card', 'debit_card', 'upi', 'cash']),
  billingCycleDay: z.number().int().min(1).max(28).nullish(),
}).superRefine((value, context) => {
  if (value.type === 'credit_card' && !value.billingCycleDay) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Billing cycle day is required for credit cards.',
      path: ['billingCycleDay'],
    });
  }

  if (value.type !== 'credit_card' && value.billingCycleDay) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Billing cycle day can only be set for credit cards.',
      path: ['billingCycleDay'],
    });
  }
});

export const categoryInputSchema = z.object({
  name: z.string().min(1),
  icon: z.string().min(1),
  color: z.string().min(1),
  includeInMonthlyBudget: z.boolean(),
});

export const budgetInputSchema = z.object({
  category: z.string().min(1),
  limit: z.number().min(0),
  month: z.string().regex(/^\d{4}-\d{2}$/),
});

export const userSettingsInputSchema = z.object({
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']),
  theme: z.enum(['light', 'dark', 'system']),
});

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/).optional(),
  requestId: z.string().regex(/^[A-Za-z0-9_-]{8,128}$/).optional(),
  timeZone: z.string().max(80).refine((value) => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
  }, 'Choose a valid IANA time zone.').optional(),
  resetConversation: z.boolean().optional(),
  page: z.number().int().min(1).max(10000).optional(),
  responseVersion: z.literal(2).optional(),
});
