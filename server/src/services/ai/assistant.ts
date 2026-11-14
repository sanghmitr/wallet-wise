import { createHash, randomUUID } from 'node:crypto';
import { format, parseISO, subMonths } from 'date-fns';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/app-error.js';
import { getBillingCycleRangeForMonth, getCurrentBillingCycleRange, getPreviousBillingCycleRange } from '../../lib/billing-cycles.js';
import type { DataStore } from '../../lib/data-store.js';
import { expenseInputSchema } from '../../schemas/domain.js';
import type { ChatIntent, Expense, ExpenseInput, PaymentMethod } from '../../types/domain.js';
import { budgetMonth, budgetStatuses, cents, compare, breakdown, filterExpenses, money, summarize, summarizeBudgets } from './chat-analytics.js';
import { createModelPlanner, type PlanGenerator } from './chat-model.js';
import { blockedWrite, calendarToday, containsName, draftSchema, explicitAdd, explicitUpdate, explicitUndo, extractAmount, extractAmounts, inferPeriod, normalize, parseLocal, planSchema, previousScope, resolveName, resolvePeriod, type Draft, type Plan, type Scope } from './chat-plan.js';
export interface ChatOptions {
  conversationId?: string;
  requestId?: string;
  timeZone?: string;
  resetConversation?: boolean;
  page?: number;
  responseVersion?: 2;
}
type Pending = {
  plan: Plan;
  field: 'paymentMethod' | 'category' | 'amount' | 'date' | 'confirmation';
  expiresAt: number;
  allowDuplicate?: boolean;
  actionId?: string;
  completed?: Expense[];
  draftIndex?: number;
};
type LastAction = {
  kind: 'add' | 'update';
  expense: Expense;
  previous?: Expense;
  at: number;
};
type Session = {
  lastPlan?: Plan;
  lastAction?: LastAction;
  pending?: Pending;
  page: number;
  touchedAt: number;
};
type BudgetStatus = ReturnType<typeof budgetStatuses>[number];
export interface ChatResponse {
  response: string;
  intent: ChatIntent;
  matches: Expense[];
  budgetAlerts: Array<{
    category: string;
    spent: number;
    limit: number;
    usage: number;
  }>;
  expense?: Expense;
  expenses?: Expense[];
  updatedExpense?: Expense;
  deletedExpenseId?: string;
  clarification?: {
    field: Pending['field'];
    choices: string[];
  };
  followUps: string[];
  result?: {
    type: Plan['operation'] | 'clarification' | 'receipt';
    currency?: string;
    scope?: Scope;
    filters?: Plan['filters'];
    summary?: ReturnType<typeof summarize>;
    breakdown?: ReturnType<typeof breakdown>;
    comparison?: ReturnType<typeof compare> & {
      scope: Scope;
      paymentMethodName?: string;
    };
    budgets?: BudgetStatus[];
    budgetSummary?: ReturnType<typeof summarizeBudgets>;
    budgetScope?: {
      month: string;
      paymentMethods: 'all';
      start: string;
      end: string;
    };
    transactions?: Expense[];
    pagination?: {
      page: number;
      pageSize: number;
      totalCount: number;
      totalPages: number;
      hasMore: boolean;
    };
    drafts?: Draft[];
    actions?: Array<{
      label: string;
      message: string;
    }>;
  };
  context: {
    conversationId: string;
    timeZone: string;
    expiresAt: string;
    modelStatus: 'not-used' | 'used' | 'unavailable';
  };
}
const conversationTtl = 30 * 60 * 1000;
const actionTtl = 5 * 60 * 1000;
const duplicateWindow = 2 * 60 * 1000;
const maxSessions = 1000;
const maxRequests = 2000;
function legacyIntent(plan: Plan): ChatIntent {
  const draft = plan.drafts[0];
  return {
    intent: plan.operation === 'add' ? 'add_expense' : plan.operation === 'budget' ? 'budget_status' : plan.operation === 'unknown' ? 'unknown' : 'get_expenses',
    filters: { category: plan.filters.category, source: plan.filters.source, paymentMethodName: plan.filters.paymentMethodName, billingCycle: plan.billingCycle, dateRange: plan.period },
    amount: draft?.amount ?? null, category: draft?.category ?? null, source: draft?.source ?? null, paymentMethodName: draft?.paymentMethodName ?? null, date: draft?.date ?? null, merchant: draft?.merchant ?? null, note: draft?.note ?? null,
  };
}
const fingerprint = (expense: ExpenseInput) => JSON.stringify([cents(expense.amount), normalize(expense.category), expense.paymentMethodId, expense.date, normalize(expense.merchant || ''), normalize(expense.note || '')]);
const snapshot = (expense: Expense) => JSON.stringify([expense.id, fingerprint(expense)]);
const expenseInput = ({ amount, category, paymentMethodId, paymentMethodName, source, date, merchant, note }: Expense): ExpenseInput => ({ amount, category, paymentMethodId, paymentMethodName, source, date, ...(merchant ? { merchant } : {}), ...(note ? { note } : {}) });
/** Bounded, expiring context, isolated by datastore, authenticated user and conversation ID. */
export function createAssistant({ generatePlan = createModelPlanner(), now = () => new Date() }: {
  generatePlan?: PlanGenerator;
  now?: () => Date;
} = {}) {
  const stores = new WeakMap<DataStore, {
    sessions: Map<string, Session>;
    queues: Map<string, Promise<unknown>>;
    requests: Map<string, {
      hash: string;
      response: ChatResponse;
      at: number;
    }>;
  }>();
  return async function assistant(store: DataStore, userId: string, message: string, options: ChatOptions = {}): Promise<ChatResponse> {
    if (!message.trim() || message.length > 4000)
      throw new AppError(400, 'Send a message between 1 and 4,000 characters.');
    message = message.trim();
    const timeZone = options.timeZone || env.chatTimeZone;
    try {
      new Intl.DateTimeFormat('en', { timeZone });
    }
    catch {
      throw new AppError(400, 'Choose a valid IANA time zone.');
    }
    let state = stores.get(store);
    if (!state) {
      state = { sessions: new Map(), queues: new Map(), requests: new Map() };
      stores.set(store, state);
    }
    const storeState = state;
    const conversationId = options.conversationId || 'default';
    const key = JSON.stringify([userId, conversationId]);
    // Serialize requests across a user's threads, including the duplicate check and create operation.
    const previous = storeState.queues.get(userId) || Promise.resolve();
    const task = previous.catch(() => undefined).then(async () => {
      const timestamp = now().getTime(), today = calendarToday(now(), timeZone);
      for (const [sessionKey, session] of storeState.sessions)
        if (timestamp - session.touchedAt >= conversationTtl)
          storeState.sessions.delete(sessionKey);
      for (const [requestKey, request] of storeState.requests)
        if (timestamp - request.at >= conversationTtl)
          storeState.requests.delete(requestKey);
      const requestKey = options.requestId ? JSON.stringify([userId, options.requestId]) : null;
      const hash = createHash('sha256').update(JSON.stringify({ message, conversationId, timeZone, page: options.page, responseVersion: options.responseVersion, reset: options.resetConversation })).digest('hex');
      const replay = requestKey ? storeState.requests.get(requestKey) : null;
      if (replay) {
        if (replay.hash !== hash)
          throw new AppError(409, 'This request ID was already used for another message.');
        return structuredClone(replay.response);
      }
      if (options.resetConversation)
        storeState.sessions.delete(key);
      const session = storeState.sessions.get(key) || { page: 1, touchedAt: timestamp };
      session.touchedAt = timestamp;
      storeState.sessions.delete(key);
      storeState.sessions.set(key, session);
      while (storeState.sessions.size > maxSessions)
        storeState.sessions.delete(storeState.sessions.keys().next().value!);
      if (session.pending && session.pending.expiresAt <= timestamp)
        session.pending = undefined;
      const [categories, paymentMethods, settings] = await Promise.all([store.listCategories(userId), store.listPaymentMethods(userId), store.getSettings(userId)]);
      const context: ChatResponse['context'] = { conversationId, timeZone, expiresAt: new Date(timestamp + conversationTtl).toISOString(), modelStatus: 'not-used' };
      const base = (plan: Plan, response: string, extra: Partial<ChatResponse> = {}): ChatResponse => ({ response, intent: legacyIntent(plan), matches: [], budgetAlerts: [], followUps: [], context, ...extra });
      let activeDraftIndex: number | undefined;
      const clarify = (plan: Plan, field: Pending['field'], response: string, choices: string[] = [], extra: Partial<Pending> = {}): ChatResponse => {
        session.pending = { plan: structuredClone(plan), field, expiresAt: timestamp + actionTtl, draftIndex: activeDraftIndex, ...extra };
        return base(plan, response, { clarification: { field, choices }, result: { type: 'clarification', drafts: plan.drafts, actions: choices.slice(0, 10).map((choice) => ({ label: choice, message: choice })) }, followUps: choices.slice(0, 3) });
      };
      let plan: Plan;
      let allowDuplicate = false;
      let confirmed = false;
      let actionId = options.requestId ? `${conversationId}:${options.requestId}` : randomUUID();
      let completed: Expense[] = [];
      const pending = session.pending;
      if (pending && /^(?:cancel|never mind|nevermind|no|stop)[.!]?$/i.test(message)) {
        session.pending = undefined;
        return remember(base(pending.plan, 'Cancelled. No further changes were made.'));
      }
      const confirmation = /^(?:yes|confirm|save(?: (?:both|all|another|it|them))?|add another|go ahead)[.!]?$/i.test(message);
      const independent = /^(?:show|find|how|what|which|compare|why|list|search|i (?:spent|paid)|add|log|record|undo|actually|change|update|edit)\b/i.test(message);
      if (pending && (pending.field === 'confirmation' ? confirmation : !independent)) {
        activeDraftIndex = pending.draftIndex;
        plan = structuredClone(pending.plan);
        if (pending.field === 'confirmation') {
          confirmed = true;
          allowDuplicate = !!pending.allowDuplicate;
          actionId = pending.actionId || actionId;
          completed = pending.completed || [];
        }
        else if (pending.field === 'paymentMethod') {
          const resolved = resolveName(message, paymentMethods);
          if (!resolved.value)
            return remember(clarify(plan, 'paymentMethod', 'Which payment method did you mean? Choose one of your saved methods.', resolved.choices.map(({ name }) => name)));
          if (plan.operation === 'add' || plan.operation === 'update')
            plan.drafts = plan.drafts.map((draft, index) => index === (pending.draftIndex ?? 0) ? ({ ...draft, paymentMethodName: resolved.value!.name, source: null }) : draft);
          else {
            plan.filters.paymentMethodName = resolved.value.name;
            plan.filters.source = null;
          }
        }
        else if (pending.field === 'category') {
          const resolved = resolveName(message, categories);
          if (!resolved.value)
            return remember(clarify(plan, 'category', 'Which category should I use?', resolved.choices.map(({ name }) => name)));
          if (plan.operation === 'add' || plan.operation === 'update')
            plan.drafts = plan.drafts.map((draft, index) => index === (pending.draftIndex ?? 0) ? ({ ...draft, category: resolved.value!.name }) : draft);
          else
            plan.filters.category = resolved.value.name;
        }
        else if (pending.field === 'amount') {
          if (blockedWrite(message)) {
            session.pending = undefined;
            return remember(base(plan, 'No expense was saved.'));
          }
          plan.drafts[pending.draftIndex ?? 0].amount = extractAmount(message);
        }
        else {
          const parsed = inferPeriod(message, today);
          if (!parsed)
            return remember(clarify(plan, 'date', 'Which date? Use YYYY-MM-DD, today, or yesterday.'));
          let dateScope: Scope;
          try {
            dateScope = resolvePeriod(parsed, today);
          }
          catch {
            return remember(clarify(plan, 'date', 'Use a valid YYYY-MM-DD date, today, or yesterday.', [], { draftIndex: pending.draftIndex }));
          }
          if (!dateScope.start || dateScope.start !== dateScope.end)
            return remember(clarify(plan, 'date', 'Choose one expense date, rather than an entire period.', [], { draftIndex: pending.draftIndex }));
          plan.drafts = plan.drafts.map((draft, index) => index === (pending.draftIndex ?? 0) ? ({ ...draft, date: dateScope.start }) : draft);
        }
        session.pending = undefined;
      }
      else {
        session.pending = undefined;
        if (blockedWrite(message) && (explicitAdd(message) || /\b(?:spend|spent|paid|pay|add|save|record|log|change|update|undo)\b/i.test(message))) {
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'No changes made. If you want to record a purchase, send an explicit expense command with its amount and payment method.'));
        }
        if (/\b(?:outstanding|bank balance|available balance|credit limit|minimum due|pay my|transfer money)\b/i.test(message)) {
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'I can show recorded expenses and billing-cycle spending. Outstanding balances and payments need bank statements and repayment data, which this ledger does not track.'));
        }
        const withoutMethods = paymentMethods.reduce((value, method) => value.split(normalize(method.name)).join(' '), normalize(message));
        const managementCommand = message.replace(/^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:add|log|record|save)\s+/i, '').replace(/^(?:(?:a|an|my|the|new)\s+)+/i, '');
        if (explicitAdd(message) && /^(?:budget|category|payment method|(?:credit |debit )?card|account)\b/i.test(managementCommand) && !/\b(?:expense|purchase|transaction)\b/i.test(managementCommand))
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'Manage categories and budgets in Budgets, and payment methods in Payments. No expense was recorded.'));
        if (/\b(?:repayment|repay|pay off|card payment|card bill|payment to|transfer to)\b/i.test(message))
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'Card repayments and account transfers are not spending entries in this ledger. I have not recorded one as an expense.'));
        if ((explicitAdd(message) && /\b(?:income|salary|refund(?:ed)?|cashback|reimbursements?)\b/i.test(withoutMethods)) || /^(?:i\s+)?(?:received|earned)\b/i.test(message))
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'This ledger records expenses. Income, refunds, cashback and reimbursements need separate transaction types, so I have not recorded this as an expense.'));
        try {
          plan = parseLocal(message, categories, paymentMethods, today, session.lastPlan);
        }
        catch {
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'I could not resolve that date. Use a valid YYYY-MM-DD date, today, or yesterday. No changes were made.'));
        }
        if (plan.operation === 'unknown') {
          try {
            plan = planSchema.parse(await generatePlan({ message, today, categories, paymentMethods, previousPlan: session.lastPlan }));
            context.modelStatus = 'used';
          }
          catch {
            context.modelStatus = 'unavailable';
          }
        }
        // A model plan cannot authorize a write or silently turn a normal month question into a card cycle.
        if ((plan.operation === 'add' && !explicitAdd(message)) || (plan.operation === 'update' && !explicitUpdate(message)) || (plan.operation === 'undo' && !explicitUndo(message))) {
          return remember(base(planSchema.parse({ operation: 'unknown' }), 'No changes made. To add an expense, say “I spent 450 on lunch using Cash.” To correct the last expense, say “Change that to 500.”'));
        }
        if (plan.billingCycle.mode && !/\b(?:billing|statement) cycle\b/i.test(message) && !session.lastPlan?.billingCycle.mode)
          plan.billingCycle = { mode: null, referenceMonth: null };
      }
      const parsedPlan = planSchema.safeParse(plan);
      if (!parsedPlan.success)
        return remember(base(planSchema.parse({ operation: 'unknown' }), 'I could not resolve those values. Check the amount and use valid dates in YYYY-MM-DD format. No changes were made.'));
      plan = parsedPlan.data;
      if (plan.operation === 'unknown')
        return remember(base(plan, 'I can add expenses, search by merchant, amount or payment method, compare periods, show spending breakdowns, and check monthly budgets. Try “Show food expenses above 500 this month.”'));
      if (plan.operation === 'undo') {
        const action = session.lastAction;
        if (!action || timestamp - action.at >= actionTtl)
          return remember(base(plan, 'There is no recent chat expense action to undo. You can manage existing transactions from Home.'));
        const current = (await store.listExpenses(userId)).find(({ id }) => id === action.expense.id);
        if (!current || snapshot(current) !== snapshot(action.expense))
          return remember(base(plan, 'That expense has changed since the chat action. Review it in Home before making another change.'));
        if (action.kind === 'update' && action.previous) {
          const restored = await store.updateExpense(userId, current.id, expenseInput(action.previous), current);
          session.lastAction = undefined;
          return remember(base(plan, 'Restored the expense to its previous values.', { updatedExpense: restored, result: { type: 'receipt', transactions: [restored] } }));
        }
        await store.deleteExpense(userId, current.id, current);
        session.lastAction = undefined;
        return remember(base(plan, `Removed the ${money(current.amount, settings.currency)} expense from ${current.paymentMethodName}.`, { deletedExpenseId: current.id, result: { type: 'receipt' } }));
      }
      if (plan.operation === 'add' || plan.operation === 'update') {
        if (!plan.drafts.length)
          plan.drafts = [draftSchema.parse({})];
        const isUpdate = plan.operation === 'update';
        const previousAction = isUpdate ? session.lastAction : undefined;
        let existing: Expense | undefined;
        const ledger = await store.listExpenses(userId);
        const mentionedCurrencies = [...message.matchAll(/\b(INR|USD|EUR|GBP|AED)\b|[₹$€£]|\brs\.?\b/gi)].map(([token]) => ({ '₹': 'INR', '$': 'USD', '€': 'EUR', '£': 'GBP', 'RS': 'INR', 'RS.': 'INR' }[token.toUpperCase()] || token.toUpperCase()));
        if (mentionedCurrencies.some((currency) => currency !== settings.currency))
          return remember(base(plan, `Your ledger uses ${settings.currency}. Enter the expense amount in ${settings.currency}; automatic currency conversion is not supported. No changes were made.`));
        if (!isUpdate && explicitAdd(message) && extractAmounts(message, [...paymentMethods.map(({ name }) => name), ...ledger.map(({ merchant }) => merchant).filter((value): value is string => !!value)]).length > plan.drafts.length)
          return remember(base(plan, 'I found multiple amounts that need separating. Send each expense as “200 for lunch and 80 for a cab”, or record them one at a time. No expenses were saved.'));
        if (isUpdate) {
          if (!previousAction || timestamp - previousAction.at >= actionTtl)
            return remember(base(plan, 'Which expense should change? There is no recent chat expense to correct. Open the transaction in Home to edit it.'));
          existing = ledger.find(({ id }) => id === previousAction.expense.id);
          if (!existing || snapshot(existing) !== snapshot(previousAction.expense))
            return remember(base(plan, 'That expense has changed. Review its current values in Home before editing it.'));
          if (plan.drafts.length !== 1)
            return remember(base(plan, 'Correct one expense at a time. No changes made.'));
        }
        const inputs: ExpenseInput[] = [];
        for (const [index, draft] of plan.drafts.entries()) {
          activeDraftIndex = index;
          if (!isUpdate && !draft.date && (inferPeriod(message, today) || plan.period.preset || plan.period.start || plan.period.end))
            return remember(clarify(plan, 'date', `Which date was expense ${index + 1}? Use YYYY-MM-DD, today, or yesterday.`));
          if (draft.amount === null && !isUpdate)
            return remember(clarify(plan, 'amount', 'How much was the expense?'));
          const amount = draft.amount ?? existing!.amount;
          if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(cents(amount)) || Math.abs(amount * 100 - cents(amount)) > 0.000001)
            return remember(base(plan, 'Use a positive expense amount with at most two decimal places. No changes were made.'));
          let category = draft.category || (isUpdate ? existing!.category : null);
          if (!category)
            category = categories.find(({ name }) => normalize(name) === 'other')?.name || null;
          const categoryMatch = category ? resolveName(category, categories) : null;
          if (!categoryMatch?.value)
            return remember(clarify(plan, 'category', 'Which saved category should I use?', (categoryMatch?.choices || categories).map(({ name }) => name)));
          category = categoryMatch.value.name;
          const requested = draft.paymentMethodName;
          let method: PaymentMethod | null = null;
          if (requested) {
            const match = resolveName(requested, paymentMethods);
            if (!match.value)
              return remember(clarify(plan, 'paymentMethod', `I could not uniquely match “${requested}”. Which saved payment method should I use?`, match.choices.map(({ name }) => name)));
            method = match.value;
          }
          else if (draft.source) {
            const choices = paymentMethods.filter(({ type }) => type === draft.source);
            if (choices.length !== 1)
              return remember(clarify(plan, 'paymentMethod', 'Which payment method did you use?', choices.length ? choices.map(({ name }) => name) : paymentMethods.map(({ name }) => name)));
            method = choices[0];
          }
          else if (existing)
            method = paymentMethods.find(({ id }) => id === existing!.paymentMethodId) || null;
          else if (paymentMethods.length === 1)
            method = paymentMethods[0];
          if (!method)
            return remember(clarify(plan, 'paymentMethod', paymentMethods.length ? 'Which payment method did you use?' : 'Add a payment method in Payments, then try again.', paymentMethods.map(({ name }) => name)));
          if (draft.source && draft.source !== method.type)
            return remember(clarify(plan, 'paymentMethod', 'The payment method and payment type conflict. Which saved method should I use?', paymentMethods.map(({ name }) => name)));
          const input = expenseInputSchema.safeParse({ amount, category, paymentMethodId: method.id, paymentMethodName: method.name, source: method.type, date: draft.date || existing?.date || today, ...((draft.merchant || existing?.merchant) ? { merchant: draft.merchant || existing?.merchant } : {}), ...((draft.note || existing?.note || draft.merchant) ? { note: draft.note || existing?.note || draft.merchant } : {}) });
          if (!input.success)
            return remember(base(plan, 'Check the expense date and description. Use a valid YYYY-MM-DD date, a merchant up to 80 characters, and a note up to 120 characters. No changes were made.'));
          inputs.push(input.data);
        }
        if (isUpdate) {
          if (fingerprint(inputs[0]) === fingerprint(existing!))
            return remember(base(plan, 'Those values already match the expense. No changes made.'));
          const updated = await store.updateExpense(userId, existing!.id, inputs[0], existing);
          session.lastAction = { kind: 'update', expense: updated, previous: existing, at: timestamp };
          return remember(base(plan, `Updated ${updated.merchant || updated.category} to ${money(updated.amount, settings.currency)} · ${updated.paymentMethodName} · ${updated.date}. Reply “Undo” to restore it.`, { updatedExpense: updated, result: { type: 'receipt', transactions: [updated], actions: [{ label: 'Undo', message: 'Undo' }] }, followUps: ['Undo'] }));
        }
        // Freeze every displayed value before a confirmation, including a date near midnight.
        plan.drafts = inputs.map((input) => draftSchema.parse({ amount: input.amount, category: input.category, paymentMethodName: input.paymentMethodName, source: input.source, date: input.date, merchant: input.merchant || null, note: input.note || null }));
        const duplicates = inputs.some((input, index) => ledger.some((expense) => expense.id !== createHash('sha256').update(`${userId}:chat:${actionId}:${index}`).digest('hex') && fingerprint(expense) === fingerprint(input) && timestamp - Date.parse(expense.createdAt) >= 0 && timestamp - Date.parse(expense.createdAt) < duplicateWindow));
        if (duplicates && !allowDuplicate)
          return remember(clarify(plan, 'confirmation', 'An identical expense was just recorded. Do you want to save another?', ['Save another', 'Cancel'], { allowDuplicate: true, actionId }));
        if (inputs.length > 1 && !confirmed)
          return remember(clarify(plan, 'confirmation', `I found ${inputs.length} expenses:\n${inputs.map((input) => `${money(input.amount, settings.currency)} · ${input.merchant || input.category} · ${input.paymentMethodName} · ${input.date}`).join('\n')}\nReply “Save all” to record them.`, ['Save all', 'Cancel'], { actionId }));
        const pendingBatch: Pending = { plan: structuredClone(plan), field: 'confirmation', expiresAt: timestamp + actionTtl, allowDuplicate: true, actionId, completed };
        session.pending = pendingBatch;
        try {
          for (let index = completed.length; index < inputs.length; index++) {
            const saved = await store.createExpense(userId, inputs[index], `chat:${actionId}:${index}`);
            completed.push(saved);
            pendingBatch.completed = [...completed];
          }
        }
        catch (error) {
          if (completed.length)
            return remember(base(plan, `${completed.length} of ${inputs.length} expenses were saved. Reply “Save all” to retry the remaining items, or “Cancel” to stop.`, { expenses: [...completed], result: { type: 'receipt', transactions: [...completed], actions: [{ label: 'Retry remaining', message: 'Save all' }, { label: 'Cancel', message: 'Cancel' }] } }));
          throw error;
        }
        session.pending = undefined;
        session.lastAction = { kind: 'add', expense: completed[completed.length - 1], at: timestamp };
        const single = completed.length === 1 ? completed[0] : null;
        return remember(base(plan, single ? `Added ${money(single.amount, settings.currency)} · ${single.merchant || single.category} · ${single.category} · ${single.paymentMethodName} · ${single.date}. Reply “Undo” to remove it.` : `Added ${completed.length} expenses totaling ${money(summarize(completed).total, settings.currency)}.`, { ...(single ? { expense: single } : { expenses: completed }), matches: completed, result: { type: 'receipt', transactions: completed, summary: summarize(completed), actions: [{ label: 'Undo last expense', message: 'Undo' }] }, followUps: ['Undo'] }));
      }
      let paymentMethod: PaymentMethod | null = null;
      if (plan.filters.paymentMethodName) {
        const match = resolveName(plan.filters.paymentMethodName, paymentMethods);
        if (!match.value)
          return remember(clarify(plan, 'paymentMethod', `Which saved method did you mean by “${plan.filters.paymentMethodName}”?`, match.choices.map(({ name }) => name)));
        paymentMethod = match.value;
        plan.filters.paymentMethodName = paymentMethod.name;
        plan.filters.source = null;
      }
      if (plan.filters.category) {
        const match = resolveName(plan.filters.category, categories);
        if (!match.value)
          return remember(clarify(plan, 'category', `Which saved category did you mean by “${plan.filters.category}”?`, match.choices.map(({ name }) => name)));
        plan.filters.category = match.value.name;
      }
      let scope: Scope;
      try {
        scope = resolvePeriod(plan.period, today);
      }
      catch {
        return remember(base(plan, 'Choose a valid date range with the start on or before the end. No filters were broadened.'));
      }
      let comparisonScope: Scope | undefined;
      if (plan.billingCycle.mode) {
        if (!paymentMethod)
          return remember(clarify(plan, 'paymentMethod', 'Which credit card billing cycle should I show?', paymentMethods.filter(({ type }) => type === 'credit_card').map(({ name }) => name)));
        if (paymentMethod.type !== 'credit_card' || !paymentMethod.billingCycleDay)
          return remember(base(plan, `${paymentMethod.name} has no credit-card billing cycle configured. Set its closing day in Payments.`));
        const reference = parseISO(`${today}T12:00:00`);
        const cycle = plan.billingCycle.mode === 'month' && plan.billingCycle.referenceMonth ? getBillingCycleRangeForMonth(paymentMethod.billingCycleDay, plan.billingCycle.referenceMonth) : plan.billingCycle.mode === 'previous' ? getPreviousBillingCycleRange(paymentMethod.billingCycleDay, reference) : getCurrentBillingCycleRange(paymentMethod.billingCycleDay, reference);
        scope = { start: cycle.start, end: cycle.end, label: `Billing cycle ${cycle.start} – ${cycle.end}` };
        const previousMonth = format(subMonths(parseISO(`${cycle.referenceMonth}-01`), 1), 'yyyy-MM');
        const prior = getBillingCycleRangeForMonth(paymentMethod.billingCycleDay, previousMonth);
        comparisonScope = { start: prior.start, end: prior.end, label: `Billing cycle ${prior.start} – ${prior.end}` };
      }
      if (plan.filters.minAmount !== null && plan.filters.maxAmount !== null && plan.filters.minAmount > plan.filters.maxAmount)
        return remember(base(plan, 'The minimum amount must not exceed the maximum amount.'));
      const ledger = await store.listExpenses(userId);
      if (!plan.filters.merchant) {
        const merchants = [...new Set(ledger.map(({ merchant }) => merchant).filter((merchant): merchant is string => !!merchant))].filter((merchant) => containsName(message, merchant)).sort((a, b) => b.length - a.length);
        if (merchants.length === 1)
          plan.filters.merchant = merchants[0];
      }
      const matches = filterExpenses(ledger, plan, scope, paymentMethod?.id);
      const summary = summarize(matches);
      const groups = breakdown(matches, plan.groupBy);
      const month = budgetMonth(scope);
      let budgets: BudgetStatus[] = [];
      if (month)
        budgets = budgetStatuses(ledger, await store.listBudgets(userId, month), categories, month, today);
      if (plan.filters.category)
        budgets = budgets.filter(({ category }) => normalize(category) === normalize(plan.filters.category!));
      const budgetAlerts = budgets.filter((budget) => budget.usage !== null && budget.usage >= .8).map(({ category, spent, limit, usage }) => ({ category, spent, limit, usage: usage! }));
      const page = /^(?:show )?(?:more|next page|more transactions)[.!]?$/i.test(message) ? session.page + 1 : options.page || 1;
      const sorted = [...matches].sort((a, b) => (plan.sort === 'amount-desc' ? b.amount - a.amount : plan.sort === 'amount-asc' ? a.amount - b.amount : b.date.localeCompare(a.date)) || a.id.localeCompare(b.id));
      const transactions = sorted.slice((page - 1) * plan.limit, page * plan.limit);
      const result: NonNullable<ChatResponse['result']> = { type: plan.operation, currency: settings.currency, scope, filters: plan.filters, summary, transactions, pagination: { page, pageSize: plan.limit, totalCount: matches.length, totalPages: Math.ceil(matches.length / plan.limit), hasMore: page * plan.limit < matches.length } };
      if (month) {
        result.budgets = budgets;
        result.budgetScope = { month, paymentMethods: 'all', start: `${month}-01`, end: month === today.slice(0, 7) ? today : format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0), 'yyyy-MM-dd') };
      }
      const scopeText = `${scope.label}${plan.filters.category ? ` · ${plan.filters.category}` : ''}${paymentMethod ? ` · ${paymentMethod.name}` : plan.filters.source ? ` · ${plan.filters.source.replace('_', ' ')}` : ''}${plan.filters.merchant ? ` · merchant: ${plan.filters.merchant}` : ''}`;
      let response = `${money(summary.total, settings.currency)} across ${summary.count} ${summary.count === 1 ? 'expense' : 'expenses'}.\n${scopeText}.`;
      if (!matches.length)
        response = `No expenses match these filters.\n${scopeText}. Try another period or remove a filter.`;
      if (plan.operation === 'breakdown' || plan.operation === 'trend') {
        result.breakdown = groups;
        if (groups.length)
          response += `\n${groups.slice(0, 8).map((group) => `${group.label}: ${money(group.total, settings.currency)} (${group.percentage}%)`).join('\n')}${groups.length > 8 ? `\n${groups.length - 8} more groups are included in the breakdown.` : ''}`;
      }
      if (plan.operation === 'compare') {
        let comparisonMethod: PaymentMethod | null = null;
        if (plan.comparisonPaymentMethodName) {
          const resolved = resolveName(plan.comparisonPaymentMethodName, paymentMethods);
          if (!resolved.value)
            return remember(base(plan, `I could not uniquely match comparison method “${plan.comparisonPaymentMethodName}”. Use two exact method names from Payments.`));
          comparisonMethod = resolved.value;
          comparisonScope = scope;
        }
        try {
          comparisonScope = comparisonScope || (plan.comparisonPeriod ? resolvePeriod(plan.comparisonPeriod, today) : previousScope(scope, today));
        }
        catch {
          return remember(base(plan, 'Choose a valid comparison period.'));
        }
        const comparison = compare(matches, filterExpenses(ledger, plan, comparisonScope, comparisonMethod?.id || paymentMethod?.id), plan.groupBy);
        result.comparison = { ...comparison, scope: comparisonScope, ...(comparisonMethod ? { paymentMethodName: comparisonMethod.name } : {}) };
        response = `${money(comparison.current.total, settings.currency)} (${scopeText}) versus ${money(comparison.previous.total, settings.currency)} (${comparisonScope.label}${comparisonMethod ? ` · ${comparisonMethod.name}` : ''}).\n${comparison.difference === 0 ? 'No change' : `${comparison.difference > 0 ? 'Higher by' : 'Lower by'} ${money(Math.abs(comparison.difference), settings.currency)}${comparison.percentage === null ? '' : ` (${Math.abs(comparison.percentage)}%)`}`}. These are the labelled periods; the current month may be incomplete.`;
        const changes = comparison.changes.filter(({ difference }) => difference !== 0).slice(0, 3);
        if (changes.length)
          response += `\nLargest recorded changes:\n${changes.map(({ label, difference }) => `${label}: ${difference > 0 ? '+' : '−'}${money(Math.abs(difference), settings.currency)}`).join('\n')}`;
      }
      if (plan.operation === 'budget') {
        if (!month)
          response = 'Budgets apply to a calendar month. Ask for this month or a specific month, rather than a range spanning months.';
        else if (!budgets.length)
          response = `No tracked category budgets are set for ${month}${plan.filters.category ? ` in ${plan.filters.category}` : ''}. You can set them in Budgets.`;
        else
          response = `Monthly budgets · ${month} · all payment methods\n${budgets.map((budget) => `${budget.category}: ${money(Math.abs(budget.remaining), settings.currency)} ${budget.remaining < 0 ? 'over budget' : 'remaining'} · ${money(budget.spent, settings.currency)} of ${money(budget.limit, settings.currency)}${budget.usage === null ? '' : ` (${Math.round(budget.usage * 100)}%)`}`).join('\n')}${paymentMethod || plan.filters.source || plan.filters.merchant || plan.filters.minAmount !== null || plan.filters.maxAmount !== null ? `\nYour filtered transactions total ${money(summary.total, settings.currency)}. Monthly budget usage includes all payment methods, merchants and amounts.` : ''}`;
        if (month && budgets.length) {
          result.budgetSummary = summarizeBudgets(budgets, month, today);
          if (/\b(?:daily|per day|allowance)\b/i.test(message) && result.budgetSummary.dailyAllowance !== null)
            response += `\n${money(result.budgetSummary.dailyAllowance, settings.currency)} per day across the ${result.budgetSummary.daysRemaining} remaining days, including today, would fit these recorded category budgets. This excludes unbudgeted categories and is not an available account balance.`;
        }
      }
      session.lastPlan = structuredClone(plan);
      session.page = page;
      const followUps = plan.operation === 'compare' ? ['Show matching transactions', 'Break that down by merchant'] : ['Compare with last month', 'Show matching transactions', plan.filters.category ? 'Show all categories this month' : 'Show spending by category'];
      return remember(base(plan, response, { matches: options.responseVersion === 2 ? transactions : sorted, budgetAlerts, result, followUps }));
      function remember(response: ChatResponse) {
        if (requestKey) {
          storeState.requests.set(requestKey, { hash, response: structuredClone(response), at: timestamp });
          while (storeState.requests.size > maxRequests)
            storeState.requests.delete(storeState.requests.keys().next().value!);
        }
        return response;
      }
    });
    storeState.queues.set(userId, task);
    try {
      return await task;
    }
    finally {
      if (storeState.queues.get(userId) === task)
        storeState.queues.delete(userId);
    }
  };
}
export const handleAssistantMessage = createAssistant();
