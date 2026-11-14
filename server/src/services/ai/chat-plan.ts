import { addDays, endOfMonth, format, parseISO, startOfWeek, subDays, subMonths } from 'date-fns';
import { z } from 'zod';
import type { Category, PaymentMethod, PaymentSource } from '../../types/domain.js';
import { isoDateSchema } from '../../schemas/validation.js';
const nullableText = z.string().trim().min(1).max(120).nullable().default(null);
const sourceSchema = z.enum(['cash', 'upi', 'credit_card', 'debit_card']).nullable().default(null);
export const periodSchema = z.object({
  preset: z.enum(['this-month', 'last-month', 'last-30-days', 'today', 'yesterday', 'this-week', 'last-week', 'last-weekend', 'all-time']).nullable().default(null),
  start: isoDateSchema.nullable().default(null),
  end: isoDateSchema.nullable().default(null),
}).strict();
export const draftSchema = z.object({
  amount: z.number().finite().nullable().default(null),
  category: nullableText,
  paymentMethodName: nullableText,
  source: sourceSchema,
  date: isoDateSchema.nullable().default(null),
  merchant: z.string().trim().min(1).max(80).nullable().default(null),
  note: nullableText,
}).strict();
export const planSchema = z.object({
  operation: z.enum(['summary', 'search', 'breakdown', 'compare', 'trend', 'budget', 'add', 'update', 'undo', 'unknown']),
  filters: z.object({
    category: nullableText,
    paymentMethodName: nullableText,
    source: sourceSchema,
    merchant: nullableText,
    minAmount: z.number().finite().nonnegative().nullable().default(null),
    maxAmount: z.number().finite().nonnegative().nullable().default(null),
    minExclusive: z.boolean().default(false),
    maxExclusive: z.boolean().default(false),
  }).strict().default({}),
  period: periodSchema.default({}),
  comparisonPeriod: periodSchema.nullable().default(null),
  comparisonPaymentMethodName: nullableText,
  billingCycle: z.object({
    mode: z.enum(['current', 'previous', 'month']).nullable().default(null),
    referenceMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable().default(null),
  }).strict().default({}),
  groupBy: z.enum(['category', 'merchant', 'paymentMethod', 'day']).default('category'),
  sort: z.enum(['date-desc', 'amount-desc', 'amount-asc']).default('date-desc'),
  limit: z.number().int().min(1).max(100).default(20),
  drafts: z.array(draftSchema).max(10).default([]),
}).strict();
export type Plan = z.infer<typeof planSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type Period = z.infer<typeof periodSchema>;
export type Scope = {
  start: string | null;
  end: string | null;
  label: string;
};
export const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function containsName(message: string, name: string) {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(normalize(name))}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(normalize(message));
}
export function calendarToday(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function resolvePeriod(period: Period, today: string): Scope {
  const day = parseISO(today);
  let start: string | null = null;
  let end: string | null = today;
  // Explicit dates take precedence over a model's redundant preset.
  if (period.start || period.end) {
    if (!period.start || !period.end || period.start > period.end)
      throw new Error('Choose a valid start and end date.');
    start = period.start;
    end = period.end;
  }
  else {
    switch (period.preset || 'this-month') {
      case 'today':
        start = today;
        break;
      case 'yesterday':
        start = end = format(subDays(day, 1), 'yyyy-MM-dd');
        break;
      case 'last-30-days':
        start = format(subDays(day, 29), 'yyyy-MM-dd');
        break;
      case 'last-month': {
        const previous = subMonths(day, 1);
        start = format(previous, 'yyyy-MM-01');
        end = format(endOfMonth(previous), 'yyyy-MM-dd');
        break;
      }
      case 'this-week':
        start = format(startOfWeek(day, { weekStartsOn: 1 }), 'yyyy-MM-dd');
        break;
      case 'last-week': {
        const monday = startOfWeek(day, { weekStartsOn: 1 });
        start = format(subDays(monday, 7), 'yyyy-MM-dd');
        end = format(subDays(monday, 1), 'yyyy-MM-dd');
        break;
      }
      case 'last-weekend': {
        const monday = startOfWeek(day, { weekStartsOn: 1 });
        start = format(subDays(monday, 2), 'yyyy-MM-dd');
        end = format(subDays(monday, 1), 'yyyy-MM-dd');
        break;
      }
      case 'all-time':
        end = null;
        break;
      default: start = `${today.slice(0, 7)}-01`;
    }
  }
  const label = start && end ? `${format(parseISO(start), 'd MMM yyyy')} – ${format(parseISO(end), 'd MMM yyyy')}` : 'All recorded dates';
  return { start, end, label };
}
export function inferPeriod(message: string, today: string): Period | null {
  const text = normalize(message);
  const dates = message.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (dates?.length)
    return { preset: null, start: dates[0], end: dates[1] || dates[0] };
  const days = text.match(/\blast\s+(\d{1,4})\s+days\b/);
  if (days && Number(days[1]) > 0)
    return { preset: null, start: format(subDays(parseISO(today), Number(days[1]) - 1), 'yyyy-MM-dd'), end: today };
  if (/\bthis year\b/.test(text))
    return { preset: null, start: `${today.slice(0, 4)}-01-01`, end: today };
  if (/\blast year\b/.test(text))
    return { preset: null, start: `${Number(today.slice(0, 4)) - 1}-01-01`, end: `${Number(today.slice(0, 4)) - 1}-12-31` };
  const lastWeekday = text.match(/\blast (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (lastWeekday) {
    const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(lastWeekday[1]);
    const distance = (parseISO(today).getDay() - weekday + 7) % 7 || 7;
    const date = format(subDays(parseISO(today), distance), 'yyyy-MM-dd');
    return { preset: null, start: date, end: date };
  }
  const presets: Array<[
    RegExp,
    Period['preset']
  ]> = [
    [/\byesterday\b/, 'yesterday'], [/\btoday\b/, 'today'], [/\blast weekend\b/, 'last-weekend'],
    [/\blast week\b/, 'last-week'], [/\bthis week\b/, 'this-week'], [/\blast 30 days\b/, 'last-30-days'],
    [/\b(?:this|current) month\b|\bmonth to date\b/, 'this-month'], [/\b(?:last|previous) month\b/, 'last-month'],
    [/\ball[- ]time\b|\ball recorded dates\b/, 'all-time'],
  ];
  for (const [pattern, preset] of presets)
    if (pattern.test(text))
      return { preset, start: null, end: null };
  const month = text.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b(?:\s+(\d{4}))?/);
  if (month) {
    const index = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'].indexOf(month[1]) + 1;
    const trailingYear = text.match(new RegExp(`\\b${month[1]}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,\\s*|\\s+)(\\d{4})\\b`))?.[1];
    const start = `${month[2] || trailingYear || today.slice(0, 4)}-${String(index).padStart(2, '0')}-01`;
    const namedDay = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${month[1]}\\b`))?.[1] || text.match(new RegExp(`\\b${month[1]}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)\\b`))?.[1];
    if (namedDay) {
      const date = `${start.slice(0, 7)}-${namedDay.padStart(2, '0')}`;
      return { preset: null, start: date, end: date };
    }
    return { preset: null, start, end: start.slice(0, 7) === today.slice(0, 7) ? today : format(endOfMonth(parseISO(start)), 'yyyy-MM-dd') };
  }
  return null;
}
const categoryWords: Array<[
  RegExp,
  string
]> = [
  [/\b(food|dining|lunch|dinner|breakfast|zomato|swiggy|cafe|coffee|restaurant)\b/i, 'Food & Dining'],
  [/\b(travel|trip|uber|ola|metro|cab|taxi|bus)\b/i, 'Travel'],
  [/\b(shopping|shop|amazon|myntra)\b/i, 'Shopping'],
  [/\b(rent|electricity|utilities|utility|bills?)\b/i, 'Rent & Utilities'],
  [/\b(grocer(?:y|ies)|supermarket)\b/i, 'Groceries'],
  [/\b(health|medicine|doctor|pharmacy)\b/i, 'Health'],
];
export function inferCategory(message: string, categories: Category[]) {
  const exact = categories.filter((item) => containsName(message, item.name)).sort((a, b) => b.name.length - a.name.length)[0];
  if (exact)
    return exact.name;
  const inferred = categoryWords.find(([pattern]) => pattern.test(message))?.[1];
  return categories.find((item) => normalize(item.name) === normalize(inferred || ''))?.name || null;
}
export function inferSource(message: string): PaymentSource | null {
  if (/\b(upi|gpay|phonepe)\b/i.test(message))
    return 'upi';
  if (/\bdebit(?:[ -]card)?\b/i.test(message))
    return 'debit_card';
  if (/\bcredit(?:[ -]card)?\b|\bcard\b/i.test(message))
    return 'credit_card';
  if (/\bcash\b/i.test(message))
    return 'cash';
  return null;
}
export function paymentMentions(message: string, methods: PaymentMethod[]) {
  let remaining = normalize(message);
  const matches: Array<{
    method: PaymentMethod;
    index: number;
  }> = [];
  for (const method of [...methods].sort((a, b) => b.name.length - a.name.length)) {
    if (!containsName(remaining, method.name))
      continue;
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegex(normalize(method.name))})(?=$|[^\\p{L}\\p{N}])`, 'iu');
    const match = pattern.exec(remaining)!;
    matches.push({ method, index: match.index + match[1].length });
    remaining = remaining.replace(pattern, (_all, before, name) => before + ' '.repeat(name.length));
  }
  return matches.sort((a, b) => a.index - b.index).map(({ method }) => method);
}
export function namedPayment(message: string, methods: PaymentMethod[]) {
  const distinct = paymentMentions(message, methods);
  if (distinct.length > 1)
    return distinct.map((method) => method.name).join(' or ');
  if (distinct[0])
    return distinct[0].name;
  const phrase = message.match(/\b(?:using|via|with|from)\s+(.+?)(?=\s+(?:for|on|this|last|today|yesterday|current|previous|above|below|over|under)\b|[?.!,;]|$)/i)?.[1]?.trim();
  if (!phrase || /^(?:my )?(?:cash|upi|gpay|phonepe|(?:credit|debit) card|card)$/i.test(phrase))
    return null;
  // Date phrases and category groupings are never payment methods.
  if (/^(?:\d|yesterday|today|last|this|each|category|merchant|payment|january|february|march|april|may\b|june|july|august|september|october|november|december)/i.test(phrase))
    return null;
  return phrase;
}
export function resolveName<T extends {
  name: string;
}>(requested: string, items: T[]) {
  const value = normalize(requested).replace(/^my\s+/, '');
  const exact = items.filter((item) => normalize(item.name) === value);
  if (exact.length === 1)
    return { value: exact[0], choices: exact };
  const partial = items.filter((item) => containsName(item.name, value));
  return { value: partial.length === 1 ? partial[0] : null, choices: partial.length ? partial : items };
}
export function blockedWrite(message: string) {
  return /\b(?:do not|don't|don’t|dont|never|not|no need|what if|suppose|hypothetical|imagine|if i|if we|didn't|did not|haven't|haven’t|planning|plan to|would spend|might spend|will spend|just kidding|as an example)\b/i.test(message) || (/\?/.test(message) && explicitAdd(message) && !/^(?:(?:can|could|would) you\s+)(?:please\s+)?(?:add|log|record|save)\b/i.test(message.trim()));
}
export function explicitAdd(message: string) {
  return /^(?:please\s+)?(?:i(?:'ve| have)?\s+)?(?:spent|paid|bought|ordered|booked)\b/i.test(message.trim()) ||
    /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:add|log|record|save)\b/i.test(message.trim());
}
export function explicitUpdate(message: string) {
  return /^(?:actually\s+)?(?:please\s+)?(?:make (?:that|it)\b|(?:change|correct|update|edit)\s+(?:(?:that|it)\b|(?:the |my )?(?:last |recent )?(?:expense|purchase|transaction|entry)\b))/i.test(message.trim());
}
export function explicitUndo(message: string) {
  return /^(?:please\s+)?undo(?:\s+(?:that|it|(?:the )?last(?: expense| entry| action)?))?[.!]?$/i.test(message.trim());
}
export const amountPattern = '(?<![\\p{L}\\p{N}.])(?:₹|rs\\.?|inr|usd|eur|gbp|aed|\\$|€|£)?\\s*(-?(?:\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?|\\.\\d+))(?!(?:[\\p{L}\\p{N}]|\\.\\d))';
export function extractAmounts(message: string, ignoredNames: string[] = []) {
  for (const name of ignoredNames)
    message = message.replace(new RegExp(escapeRegex(name), 'gi'), '');
  const withoutDates = message.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '').replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:,?\s*\d{4})?/gi, '').replace(/\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?/gi, '');
  return [...withoutDates.matchAll(new RegExp(amountPattern, 'giu'))].map((match) => {
    if (match[1].includes(',') && !/^-?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(match[1]))
      return NaN;
    return Number(match[1].replace(/,/g, ''));
  });
}
export function extractAmount(message: string) {
  return extractAmounts(message)[0] ?? null;
}
export function parseLocal(message: string, categories: Category[], methods: PaymentMethod[], today: string, previous?: Plan): Plan {
  const text = normalize(message);
  const freshComparison = /^compare\b/i.test(text) && !!(inferCategory(message, categories) || paymentMentions(message, methods).length) && !/^compare (?:it|that|them|these|those)\b/i.test(text);
  const followup = !!previous && !freshComparison && /^(?:and\b|only\b|just\b|what about\b|how about\b|compare\b|why\b|(?:show )?(?:more|next page|more transactions)\b|show (?:the |those |matching )?transactions\b|break (?:it|that) down\b)/i.test(text);
  const plan = followup ? structuredClone(previous) : planSchema.parse({ operation: 'unknown' });
  plan.drafts = [];
  const isAdd = explicitAdd(message);
  const isUpdate = explicitUpdate(message);
  if (explicitUndo(message))
    plan.operation = 'undo';
  else if (isUpdate)
    plan.operation = 'update';
  else if (isAdd)
    plan.operation = 'add';
  else if (/\b(compare|versus|vs\.?|difference|increased|decreased)\b|^why\b/i.test(text))
    plan.operation = 'compare';
  else if (/\b(budget|remaining|allowance|exceeded)\b|\bcan i spend\b.*\b(?:daily|per day)\b/i.test(text))
    plan.operation = 'budget';
  else if (/\b(trend|daily|over time|by day)\b/i.test(text))
    plan.operation = 'trend';
  else if (/\b(by category|by merchant|by payment|breakdown|break down|categories|where.*money)\b|\bbreak (?:it|that) down\b/i.test(text))
    plan.operation = 'breakdown';
  else if (/\b(transactions|expenses|purchases|largest|biggest|smallest|above|below|over|under|find|search)\b/i.test(text))
    plan.operation = 'search';
  else if (/\b(spend|spent|spending|summary|total|how much|usage)\b/i.test(text))
    plan.operation = 'summary';
  else if (!followup)
    plan.operation = 'unknown';
  const category = inferCategory(message, categories);
  const method = namedPayment(message, methods);
  const source = inferSource(message);
  const period = inferPeriod(message, today);
  if (category)
    plan.filters.category = category;
  if (method) {
    plan.filters.paymentMethodName = method;
    plan.filters.source = null;
  }
  else if (source) {
    plan.filters.source = source;
    plan.filters.paymentMethodName = null;
  }
  if (/\b(?:all categories|every category)\b/i.test(text))
    plan.filters.category = null;
  if (/\b(?:all (?:payment )?methods|all cards)\b/i.test(text)) {
    plan.filters.paymentMethodName = null;
    plan.filters.source = /all cards/.test(text) ? 'credit_card' : null;
  }
  if (period) {
    plan.period = period;
    plan.billingCycle = { mode: null, referenceMonth: null };
  }
  if (/\b(?:billing|statement) cycle\b/i.test(text)) {
    plan.billingCycle.mode = /\b(last|previous) (?:billing|statement) cycle\b/i.test(text) ? 'previous' : period?.start ? 'month' : 'current';
    plan.billingCycle.referenceMonth = plan.billingCycle.mode === 'month' ? period!.start!.slice(0, 7) : null;
  }
  if (/\bby merchant\b/i.test(text))
    plan.groupBy = 'merchant';
  else if (/\bby payment\b/i.test(text))
    plan.groupBy = 'paymentMethod';
  else if (plan.operation === 'trend')
    plan.groupBy = 'day';
  else if (/\b(?:category|categories)\b/i.test(text))
    plan.groupBy = 'category';
  const merchant = message.match(/\b(?:at(?!\s+(?:least|most)\b)|merchant)\s+(.+?)(?=\s+(?:this|last|today|yesterday|using|via|above|below|over|under|on)\b|[?.,;]|$)/i)?.[1];
  if (merchant)
    plan.filters.merchant = merchant.trim();
  const subject = message.match(/^(?:show|find|list|search)(?: my)?\s+(.+?)\s+(?:expenses|purchases|transactions)\b/i)?.[1];
  if (subject && !category && !method && !source && !/\b(all|matching|my|the|these|those|largest|biggest|smallest|last|first|top|recent|daily|this|yesterday|today|above|below|\d)\b/i.test(subject))
    plan.filters.merchant = subject;
  // Common merchant names are exact ledger searches, not category-wide searches.
  const brand = message.match(/\b(zomato|swiggy|amazon|myntra|uber|ola|ikea|netflix|spotify)\b/i)?.[1];
  if (brand && !isAdd && !isUpdate)
    plan.filters.merchant = brand;
  const threshold = message.match(new RegExp(`\\b(above|over|more than|at least|below|under|less than|at most|exactly)\\s+${amountPattern}`, 'iu'));
  if (threshold) {
    if (/^(?:only|just)\b/i.test(text)) {
      plan.filters.minAmount = plan.filters.maxAmount = null;
      plan.filters.minExclusive = plan.filters.maxExclusive = false;
    }
    const value = Number(threshold[2].replace(/,/g, ''));
    if (/above|over|more than|at least/i.test(threshold[1])) {
      plan.filters.minAmount = value;
      plan.filters.minExclusive = !/at least/i.test(threshold[1]);
    }
    else if (/exactly/i.test(threshold[1])) {
      plan.filters.minAmount = plan.filters.maxAmount = value;
      plan.filters.minExclusive = plan.filters.maxExclusive = false;
    }
    else {
      plan.filters.maxAmount = value;
      plan.filters.maxExclusive = !/at most/i.test(threshold[1]);
    }
  }
  const between = message.match(new RegExp(`\\bbetween\\s+${amountPattern}\\s+and\\s+${amountPattern}`, 'iu'));
  if (between) {
    plan.filters.minAmount = Number(between[1].replace(/,/g, ''));
    plan.filters.maxAmount = Number(between[2].replace(/,/g, ''));
    plan.filters.minExclusive = plan.filters.maxExclusive = false;
  }
  if (/\b(largest|biggest|highest|most expensive)\b/i.test(text))
    plan.sort = 'amount-desc';
  else if (/\b(smallest|lowest|cheapest)\b/i.test(text))
    plan.sort = 'amount-asc';
  const limit = text.match(/\b(?:top|largest|biggest|last|first)\s+(\d{1,3})(?!\s+days)\b/);
  if (limit)
    plan.limit = Math.min(Math.max(Number(limit[1]), 1), 100);
  if (plan.operation === 'compare') {
    const comparedMethods = paymentMentions(message, methods);
    if (comparedMethods.length === 2) {
      plan.filters.paymentMethodName = comparedMethods[0].name;
      plan.filters.source = null;
      plan.comparisonPaymentMethodName = comparedMethods[1].name;
    }
    const parts = message.split(/\b(?:with|versus|vs\.?|and)\b/i);
    const first = parts.length > 1 ? inferPeriod(parts[0], today) : null;
    const second = parts.length > 1 ? inferPeriod(parts.slice(1).join(' '), today) : null;
    plan.period = first || ((previous && followup) ? previous.period : period || { preset: 'this-month', start: null, end: null });
    plan.comparisonPeriod = second || ((previous && followup && period) ? period : (previous && followup ? previous.comparisonPeriod : null));
    if (previous && followup && plan.comparisonPeriod) {
      const currentScope = resolvePeriod(plan.period, today), baseline = resolvePeriod(plan.comparisonPeriod, today);
      if (currentScope.start === baseline.start && currentScope.end === baseline.end)
        plan.comparisonPeriod = null;
    }
    if (previous && followup && period && /^(?:and|what about|how about)\b/i.test(text)) {
      plan.period = period;
      plan.comparisonPeriod = null;
    }
    plan.billingCycle = previous && followup ? previous.billingCycle : { mode: null, referenceMonth: null };
    if (plan.comparisonPaymentMethodName) {
      plan.period = period || previous?.period || { preset: 'this-month', start: null, end: null };
      plan.comparisonPeriod = null;
    }
  }
  if (isAdd || isUpdate) {
    const sharedScope = period ? resolvePeriod(period, today) : null;
    const sharedDate = sharedScope?.start === sharedScope?.end ? sharedScope?.start || null : null;
    const segments = isAdd ? message.split(/\s+(?:and|plus|also)\s+(?=(?:₹|rs\.?|inr|\$|€|£)?\s*-?\d)/i) : [message];
    plan.drafts = segments.map((segment) => {
      const segmentPeriod = inferPeriod(segment, today);
      const segmentScope = segmentPeriod ? resolvePeriod(segmentPeriod, today) : null;
      const segmentDate = segmentScope?.start === segmentScope?.end ? segmentScope?.start || null : null;
      const segmentMethod = namedPayment(segment, methods);
      const merchantName = segment.match(/\b(?:on|at|for)\s+(.+?)(?=\s+(?:using|via|with|today|yesterday|on \d{4}-)\b|[?;]|$)/i)?.[1]?.trim().replace(/[.!]$/, '') || null;
      return { amount: extractAmount(segment), category: inferCategory(segment, categories), paymentMethodName: segmentMethod || method, source: inferSource(segment) || source, date: segmentPeriod ? segmentDate : sharedDate, merchant: merchantName, note: null };
    });
  }
  return plan;
}
export function previousScope(scope: Scope, today: string): Scope {
  if (!scope.start || !scope.end)
    return resolvePeriod({ preset: 'last-month', start: null, end: null }, today);
  const start = parseISO(scope.start), end = parseISO(scope.end);
  // Calendar-month comparisons use the previous full month; arbitrary windows use the preceding equal-length window.
  if (scope.start.endsWith('-01'))
    return resolvePeriod({ preset: null, start: format(subMonths(start, 1), 'yyyy-MM-01'), end: format(endOfMonth(subMonths(start, 1)), 'yyyy-MM-dd') }, today);
  const days = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000) + 1;
  return resolvePeriod({ preset: null, start: format(subDays(start, days), 'yyyy-MM-dd'), end: format(addDays(start, -1), 'yyyy-MM-dd') }, today);
}
