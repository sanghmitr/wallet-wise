import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import { createServer } from 'node:http';
import { createChatRouter } from '../dist/routes/chat.js';
import { createAssistant } from '../dist/services/ai/assistant.js';
import { planSchema, calendarToday, resolvePeriod } from '../dist/services/ai/chat-plan.js';
import { chatRequestSchema, expenseInputSchema } from '../dist/schemas/domain.js';
import { createDataStore } from '../dist/lib/data-store.js';
const fixedNow = new Date('2026-11-15T06:30:00Z');
const methods = [
  { id: 'cash', name: 'Cash', type: 'cash', isDefault: false },
  { id: 'hdfc', name: 'HDFC', type: 'credit_card', billingCycleDay: 20, isDefault: false },
  { id: 'millennia', name: 'HDFC Millennia', type: 'credit_card', billingCycleDay: 20, isDefault: true },
  { id: 'upi', name: 'Personal UPI', type: 'upi', isDefault: false },
  { id: 'sbi', name: 'SBI SimplyCLICK', type: 'credit_card', isDefault: false },
].map(method => ({ ...method, createdAt: '2026-01-01T00:00:00Z' }));
const categories = ['Food & Dining', 'Travel', 'Shopping', 'Rent & Utilities', 'Groceries', 'Health', 'Learning', 'Other'].map((name, index) => ({ id: `c${index}`, name, icon: 'circle', color: '#888888', includeInMonthlyBudget: name !== 'Rent & Utilities', isDefault: true, createdAt: '2026-01-01T00:00:00Z' }));
const rows = [
  ['e1', 450, 'Food & Dining', 'upi', '2026-11-15', 'Zomato'],
  ['e2', 600, 'Food & Dining', 'millennia', '2026-11-14', 'Zomato'],
  ['e3', 300, 'Food & Dining', 'hdfc', '2026-11-10', 'Cafe'],
  ['e4', 1200, 'Shopping', 'millennia', '2026-11-07', 'Amazon'],
  ['e5', 10000, 'Rent & Utilities', 'upi', '2026-11-01', 'Landlord'],
  ['e6', 200, 'Travel', 'cash', '2026-11-03', 'Metro'],
  ['e7', 1800, 'Food & Dining', 'millennia', '2026-10-28', 'Restaurant'],
  ['e8', 800, 'Shopping', 'hdfc', '2026-10-16', 'Amazon'],
  ['e9', 900, 'Food & Dining', 'upi', '2026-10-05', 'Zomato'],
  ['e10', 700, 'Learning', 'upi', '2026-11-09', 'Bookstore'],
  ['e11', 1600, 'Groceries', 'upi', '2026-11-12', 'Supermarket'],
];
const initial = rows.map(([id, amount, category, method, date, merchant]) => {
  const payment = methods.find(item => item.id === method);
  return { id, amount, category, paymentMethodId: method, paymentMethodName: payment.name, source: payment.type, date, merchant, note: merchant, createdAt: `${date}T00:00:00Z` };
});
function fixture(options = {}) {
  let clock = new Date(fixedNow), modelCalls = 0;
  const users = new Map();
  const writes = [], updates = [], deletions = [], budgetMonths = [];
  const ledger = (user = 'alice') => {
    if (!users.has(user))
      users.set(user, structuredClone(initial));
    return users.get(user);
  };
  const store = {
    listCategories: async () => structuredClone(categories),
    listPaymentMethods: async () => structuredClone(methods),
    getSettings: async () => ({ currency: 'INR', theme: 'dark', updatedAt: clock.toISOString() }),
    listBudgets: async (user, month) => { budgetMonths.push({ user, month }); return [{ id: 'b1', category: 'Food & Dining', limit: month === '2026-10' ? 4000 : 1500, month, createdAt: clock.toISOString() }]; },
    listExpenses: async (user) => structuredClone(ledger(user)),
    createExpense: async (user, input, key) => {
      const id = key ? createHash('sha256').update(`${user}:${key}`).digest('hex') : `new-${writes.length}`;
      const existing = ledger(user).find(item => item.id === id);
      if (existing) {
        for (const field of Object.keys(input))
          assert.equal(existing[field], input[field]);
        return structuredClone(existing);
      }
      const expense = { id, ...input, createdAt: clock.toISOString() };
      ledger(user).push(expense);
      writes.push({ user, expense, key });
      return structuredClone(expense);
    },
    updateExpense: async (user, id, input) => {
      const index = ledger(user).findIndex(item => item.id === id);
      assert.notEqual(index, -1);
      const expense = { ...ledger(user)[index], ...input };
      ledger(user)[index] = expense;
      updates.push({ user, expense });
      return structuredClone(expense);
    },
    deleteExpense: async (user, id) => { users.set(user, ledger(user).filter(item => item.id !== id)); deletions.push({ user, id }); },
  };
  const assistant = createAssistant({ now: () => clock, generatePlan: async (context) => {
      modelCalls++;
      if (options.generatePlan)
        return options.generatePlan(context);
      throw new Error('Offline fixture');
    } });
  return { store, ledger, writes, updates, deletions, budgetMonths, get modelCalls() { return modelCalls; }, setNow(value) { clock = new Date(value); }, ask: (message, request = {}, user = 'alice') => assistant(store, user, message, request) };
}
test('monthly summary has exact dates and does not consume model quota', async () => {
  const f = fixture(), result = await f.ask('How much did I spend this month?');
  assert.equal(result.result.summary.total, 15050);
  assert.equal(result.result.summary.count, 8);
  assert.equal(result.result.scope.start, '2026-11-01');
  assert.equal(result.result.scope.end, '2026-11-15');
  assert.equal(f.modelCalls, 0);
  assert.equal(f.writes.length, 0);
});
test('last-30-days question never creates a 30-unit expense', async () => {
  const f = fixture(), result = await f.ask('How much have I spent in the last 30 days?');
  assert.equal(result.result.summary.total, 16850);
  assert.equal(f.writes.length, 0);
});
for (const query of ['Do not add this. I spent 500 on Amazon using Personal UPI.', "Don't add this, I paid 500.", 'What if I spent 500 on Amazon using Personal UPI?', 'Suppose I paid 500 for lunch.', 'I have not spent 500 on lunch.', 'I did not pay 500 on Amazon.']) {
  test(`negation/hypothetical does not authorize a write: ${query}`, async () => { const f = fixture(); await f.ask(query); assert.equal(f.writes.length, 0); assert.equal(f.modelCalls, 0); });
}
for (const amount of ['-500', '0', '1.234', '1,2,3', '99999999999999999']) {
  test(`invalid amount is never saved: ${amount}`, async () => { const f = fixture(); await f.ask(`I spent ${amount} on Amazon using Personal UPI`); assert.equal(f.writes.length, 0); });
}
test('comma amount, registered category and yesterday are saved correctly', async () => {
  const f = fixture(), result = await f.ask('I spent ₹1,250 on groceries using Personal UPI yesterday');
  assert.equal(result.expense.amount, 1250);
  assert.equal(result.expense.category, 'Groceries');
  assert.equal(result.expense.date, '2026-11-14');
  assert.equal(result.expense.paymentMethodId, 'upi');
});
test('Indian comma notation is accepted without truncation', async () => { const f = fixture(); const r = await f.ask('I spent ₹1,25,000 on rent using Cash'); assert.equal(r.expense.amount, 125000); });
test('exact long card names beat overlapping short names', async () => {
  const f = fixture(), result = await f.ask('Show HDFC Millennia expenses this month');
  assert.equal(result.result.summary.total, 1800);
  assert.ok(result.matches.every(item => item.paymentMethodId === 'millennia'));
});
test('unknown payment method asks rather than substituting another card', async () => {
  const f = fixture(), result = await f.ask('I spent 450 on Zomato using ICICI Sapphire');
  assert.equal(result.clarification.field, 'paymentMethod');
  assert.equal(f.writes.length, 0);
  const saved = await f.ask('HDFC Millennia');
  assert.equal(saved.expense.paymentMethodId, 'millennia');
  assert.equal(saved.expense.amount, 450);
});
test('unknown method on a read never broadens the results', async () => {
  const result = await fixture().ask('Show expenses using ICICI Sapphire this month');
  assert.equal(result.clarification.field, 'paymentMethod');
  assert.equal(result.matches.length, 0);
});
test('ambiguous credit-card type requires a choice', async () => {
  const f = fixture(), result = await f.ask('I paid 450 on Zomato using my credit card');
  assert.equal(result.clarification.field, 'paymentMethod');
  assert.equal(f.writes.length, 0);
});
test('reads support yesterday without treating it as a payment method', async () => { const r = await fixture().ask('Show expenses from yesterday'); assert.equal(r.result.summary.total, 600); assert.equal(r.matches.length, 1); });
test('strict amount thresholds and merchant filters query the ledger', async () => {
  const f = fixture();
  assert.equal((await f.ask('Show expenses above 1000 this month')).result.summary.total, 12800);
  const r = await f.ask('Show Zomato expenses this month');
  assert.equal(r.result.summary.total, 1050);
  assert.equal(r.matches.length, 2);
});
test('inclusive, exact and between amount filters are correct', async () => {
  const f = fixture();
  assert.equal((await f.ask('Show expenses at least 600 this month')).result.summary.total, 14100);
  assert.equal((await f.ask('Show expenses exactly 600 this month')).result.summary.total, 600);
  assert.equal((await f.ask('Show expenses between 300 and 700 this month')).result.summary.total, 2050);
});
test('arbitrary recorded merchants and absent merchants have explicit scopes', async () => {
  const f = fixture();
  assert.equal((await f.ask('Show Bookstore expenses this month')).result.summary.total, 700);
  const empty = await f.ask('Show UnknownStore purchases this month');
  assert.equal(empty.result.summary.count, 0);
  assert.match(empty.response, /UnknownStore/);
});
test('no-match category does not return the entire ledger', async () => { const r = await fixture().ask('Show health expenses this month'); assert.equal(r.matches.length, 0); assert.equal(r.result.filters.category, 'Health'); });
test('billing cycle uses the selected card and never infers utilities', async () => {
  const r = await fixture().ask('Show HDFC Millennia expenses for current billing cycle');
  assert.equal(r.result.scope.start, '2026-10-21');
  assert.equal(r.result.scope.end, '2026-11-20');
  assert.equal(r.result.summary.total, 3600);
  assert.equal(r.result.filters.category, null);
});
test('billing-cycle clarification retains the question after a card reply', async () => {
  const f = fixture();
  assert.equal((await f.ask('Show expenses for current billing cycle')).clarification.field, 'paymentMethod');
  const r = await f.ask('HDFC Millennia');
  assert.equal(r.result.summary.total, 3600);
});
test('missing card closing-day guidance points to Payments', async () => { const r = await fixture().ask('Show SBI SimplyCLICK expenses for current billing cycle'); assert.match(r.response, /Payments/); assert.doesNotMatch(r.response, /Profile/); });
test('historical budget uses its own month and complete monthly spending', async () => {
  const f = fixture(), r = await f.ask('Show my food budget status last month');
  assert.equal(r.result.budgets[0].month, '2026-10');
  assert.equal(r.result.budgets[0].spent, 2700);
  assert.equal(r.result.budgets[0].limit, 4000);
  assert.equal(r.result.budgets[0].remaining, 1300);
});
test('a card filter does not understate monthly category budget usage', async () => {
  const r = await fixture().ask('Show my food budget status using HDFC this month');
  assert.equal(r.result.summary.total, 300);
  assert.equal(r.result.budgets[0].spent, 1350);
  assert.equal(r.result.budgets[0].usage, .9);
  assert.equal(r.result.budgetScope.paymentMethods, 'all');
});
test('follow-ups retain category and payment method while replacing the month', async () => {
  const f = fixture();
  await f.ask('Show food expenses this month');
  assert.equal((await f.ask('Only Personal UPI')).result.summary.total, 450);
  const r = await f.ask('And last month?');
  assert.equal(r.result.summary.total, 900);
  assert.equal(r.result.filters.category, 'Food & Dining');
  assert.equal(r.result.filters.paymentMethodName, 'Personal UPI');
});
test('comparison calculates both periods and factual changes over the full ledger', async () => {
  const r = await fixture().ask('Compare food spending this month with last month');
  assert.equal(r.result.comparison.current.total, 1350);
  assert.equal(r.result.comparison.previous.total, 2700);
  assert.equal(r.result.comparison.percentage, -50);
  assert.match(r.response, /incomplete/);
});
test('comparison drill-down keeps the same filters', async () => {
  const f = fixture();
  await f.ask('Compare food spending this month with last month');
  const r = await f.ask('Show matching transactions');
  assert.equal(r.result.type, 'search');
  assert.equal(r.result.summary.total, 1350);
  assert.equal(r.result.filters.category, 'Food & Dining');
});
test('breakdowns and trends use all matching data, not an eight-row model sample', async () => {
  const f = fixture();
  for (let index = 0; index < 15; index++)
    f.ledger().push({ ...initial[0], id: `extra-${index}`, amount: 10 });
  const r = await f.ask('Show spending by category this month');
  assert.equal(r.result.summary.total, 15200);
  assert.equal(r.result.breakdown.find(item => item.label === 'Food & Dining').total, 1500);
  const trend = await f.ask('Show daily spending this month');
  assert.equal(trend.result.type, 'trend');
  assert.ok(trend.result.breakdown.every(item => /^2026-11-/.test(item.label)));
});
test('correction updates only the recent expense and undo restores its prior value', async () => {
  const f = fixture(), added = await f.ask('I spent 450 on Zomato using Cash');
  const corrected = await f.ask('Actually make that 500');
  assert.equal(corrected.updatedExpense.id, added.expense.id);
  assert.equal(corrected.updatedExpense.amount, 500);
  assert.equal(f.writes.length, 1);
  const restored = await f.ask('Undo');
  assert.equal(restored.updatedExpense.amount, 450);
  assert.equal(f.updates.length, 2);
});
test('undo removes only the exact recent chat-created expense', async () => {
  const f = fixture(), added = await f.ask('I spent 450 on Zomato using Cash');
  const r = await f.ask('Undo');
  assert.equal(r.deletedExpenseId, added.expense.id);
  assert.equal(f.ledger().length, initial.length);
});
test('external edits prevent an outdated undo from overwriting the ledger', async () => {
  const f = fixture(), added = await f.ask('I spent 450 on Zomato using Cash');
  f.ledger().find(item => item.id === added.expense.id).amount = 999;
  const r = await f.ask('Undo');
  assert.match(r.response, /changed/);
  assert.equal(f.deletions.length, 0);
});
test('duplicate command requests confirmation, and affirmative reply saves exactly one more', async () => {
  const f = fixture(), command = 'I spent 450 on Zomato using Cash';
  await f.ask(command);
  const duplicate = await f.ask(command);
  assert.equal(duplicate.clarification.field, 'confirmation');
  assert.equal(f.writes.length, 1);
  await f.ask('Save another');
  assert.equal(f.writes.length, 2);
});
test('concurrent retries with one request ID create one expense and return the same response', async () => {
  const f = fixture(), command = 'I spent 450 on Zomato using Cash', options = { requestId: 'request-1234' };
  const results = await Promise.all([f.ask(command, options), f.ask(command, options)]);
  assert.equal(f.writes.length, 1);
  assert.deepEqual(results[0], results[1]);
  await assert.rejects(f.ask('I spent 999 on lunch using Cash', options), error => error.statusCode === 409);
});
test('concurrent legacy requests cannot race past duplicate detection', async () => {
  const f = fixture(), command = 'I spent 450 on Zomato using Cash';
  const results = await Promise.all([f.ask(command), f.ask(command)]);
  assert.equal(f.writes.length, 1);
  assert.equal(results.filter(item => item.clarification).length, 1);
});
test('batch entry reviews both items, then saves both only after confirmation', async () => {
  const f = fixture(), proposed = await f.ask('I paid 200 for lunch and 80 for a cab using Personal UPI');
  assert.equal(proposed.result.drafts.length, 2);
  assert.equal(f.writes.length, 0);
  const saved = await f.ask('Save all');
  assert.equal(saved.expenses.length, 2);
  assert.equal(saved.result.summary.total, 280);
  assert.deepEqual(saved.expenses.map(item => item.category), ['Food & Dining', 'Travel']);
});
test('interrupted batch resumes remaining items without duplicating completed items', async () => {
  const f = fixture(), create = f.store.createExpense;
  let attempts = 0;
  f.store.createExpense = async (...args) => {
    attempts++;
    if (attempts === 2)
      throw new Error('Temporary storage failure');
    return create(...args);
  };
  await f.ask('I paid 200 for lunch and 80 for a cab using Personal UPI');
  const partial = await f.ask('Save all');
  assert.equal(partial.expenses.length, 1);
  const saved = await f.ask('Save all');
  assert.equal(saved.expenses.length, 2);
  assert.equal(f.writes.length, 2);
});
test('confirmation can be cancelled and is not triggered by a new unrelated query', async () => {
  const f = fixture();
  await f.ask('I paid 200 for lunch and 80 for a cab using Personal UPI');
  await f.ask('Cancel');
  await f.ask('Save all');
  assert.equal(f.writes.length, 0);
});
test('clarification and action permission expire independently from analysis context', async () => {
  const f = fixture();
  await f.ask('I spent 450 on Zomato using ICICI Sapphire');
  f.setNow('2026-11-15T06:36:00Z');
  await f.ask('HDFC Millennia');
  assert.equal(f.writes.length, 0);
});
test('analysis context is isolated by user and conversation ID and can be reset', async () => {
  const f = fixture();
  await f.ask('Show food expenses this month', { conversationId: 'one' });
  assert.equal((await f.ask('Only Personal UPI', { conversationId: 'one' })).result.summary.total, 450);
  assert.notEqual((await f.ask('Only Personal UPI', { conversationId: 'two' })).result?.summary?.total, 450);
  assert.notEqual((await f.ask('Only Personal UPI', { conversationId: 'one' }, 'bob')).result?.summary?.total, 450);
  assert.notEqual((await f.ask('Only Personal UPI', { conversationId: 'one', resetConversation: true })).result?.summary?.total, 450);
});
test('analysis filters never become fields or authorization for a new expense', async () => {
  const f = fixture();
  await f.ask('Show food expenses using HDFC Millennia last month');
  const added = await f.ask('I spent 200 on metro using Cash');
  assert.equal(added.expense.category, 'Travel');
  assert.equal(added.expense.paymentMethodId, 'cash');
  assert.equal(added.expense.date, '2026-11-15');
});
test('malformed and malicious model plans cannot write to the ledger', async () => {
  for (const generatePlan of [() => ({ operation: 'add', drafts: [{ amount: 500 }] }), () => ({ operation: 'nonsense' }), () => ({ operation: 'summary', filters: { minAmount: Infinity } })]) {
    const f = fixture({ generatePlan });
    await f.ask('Please help me understand something');
    assert.equal(f.writes.length, 0);
    assert.equal(f.updates.length, 0);
    assert.equal(f.deletions.length, 0);
  }
});
test('a model cannot turn a question about undo into a deletion', async () => {
  const f = fixture({ generatePlan: () => planSchema.parse({ operation: 'undo' }) });
  await f.ask('I spent 500 on lunch using Cash');
  await f.ask('What would undo do?');
  assert.equal(f.deletions.length, 0);
});
test('budget-management language cannot change the last expense amount', async () => {
  const f = fixture();
  const saved = await f.ask('I spent 500 on lunch using Cash');
  await f.ask('Change my budget to 900');
  assert.equal(f.updates.length, 0);
  assert.equal(f.ledger().find(item => item.id === saved.expense.id).amount, 500);
});
test('management commands and card repayments cannot become purchase expenses', async () => {
  for (const message of ['Add a new budget 500', 'Add card 1234', 'Record payment to my credit card 500', 'I paid my credit card bill 500 using Cash']) {
    const f = fixture();
    f.store.listPaymentMethods = async () => structuredClone([methods[0]]);
    await f.ask(message);
    assert.equal(f.writes.length, 0);
  }
});
test('a model date preset is normalized before querying, with invented cycle mode removed', async () => {
  const f = fixture({ generatePlan: () => planSchema.parse({ operation: 'summary', period: { preset: 'last-30-days' }, billingCycle: { mode: 'current' } }) });
  const r = await f.ask('Give me a financial recap');
  assert.equal(r.result.summary.total, 16850);
  assert.equal(r.result.scope.start, '2026-10-17');
  assert.equal(r.intent.filters.billingCycle.mode, null);
});
test('v2 paginates transactions but preserves totals; legacy clients retain full matches', async () => {
  const f = fixture();
  for (let i = 0; i < 25; i++)
    f.ledger().push({ ...initial[0], id: `extra-${i}`, amount: 1 });
  const first = await f.ask('Show expenses this month', { responseVersion: 2 });
  assert.equal(first.matches.length, 20);
  assert.equal(first.result.summary.count, 33);
  assert.equal(first.result.summary.total, 15075);
  const second = await f.ask('Show more', { responseVersion: 2 });
  assert.equal(second.result.pagination.page, 2);
  assert.equal(second.matches.length, 13);
  const legacy = await f.ask('Show expenses this month');
  assert.equal(legacy.matches.length, 33);
});
test('empty and invalid payloads are rejected; timezone boundaries are explicit', () => {
  assert.equal(chatRequestSchema.safeParse({ message: '   ' }).success, false);
  assert.equal(chatRequestSchema.safeParse({ message: 'x'.repeat(4001) }).success, false);
  assert.equal(chatRequestSchema.safeParse({ message: 'hello', timeZone: 'not/a/zone' }).success, false);
  assert.equal(calendarToday(new Date('2026-10-31T20:00:00Z'), 'Asia/Kolkata'), '2026-11-01');
  assert.equal(calendarToday(new Date('2026-10-31T20:00:00Z'), 'America/New_York'), '2026-10-31');
  assert.equal(resolvePeriod({ preset: 'last-month', start: null, end: null }, '2024-03-01').end, '2024-02-29');
});
test('normal entry and chat share strict amount and calendar-date validation', () => {
  const input = { amount: 1, category: 'Other', paymentMethodId: 'cash', paymentMethodName: 'Cash', source: 'cash', date: '2026-11-15' };
  for (const changes of [{ amount: -1 }, { amount: Infinity }, { amount: 1.001 }, { date: '2026-02-30' }, { date: '2026-13-01' }])
    assert.equal(expenseInputSchema.safeParse({ ...input, ...changes }).success, false);
});
test('unclear multi-amount commands do not silently drop a purchase', async () => {
  const f = fixture();
  await f.ask('I paid 200 for lunch and then 80 for a cab using Cash');
  assert.equal(f.writes.length, 0);
});
test('negative questions and rhetorical purchase descriptions never write', async () => {
  const f = fixture();
  await f.ask('I spent 500 on Amazon using Cash?');
  await f.ask('I spent 500 on lunch using Cash, just kidding');
  assert.equal(f.writes.length, 0);
});
test('polite explicit add commands still work', async () => {
  const f = fixture();
  assert.equal((await f.ask('Could you add 500 for lunch using Cash?')).expense.amount, 500);
});
test('monthly expense dates require clarification rather than inventing the first day', async () => {
  const f = fixture(), draft = await f.ask('I spent 500 on lunch using Cash last month');
  assert.equal(draft.clarification.field, 'date');
  assert.equal(f.writes.length, 0);
  const saved = await f.ask('2026-10-12');
  assert.equal(saved.expense.date, '2026-10-12');
  assert.equal(saved.expense.amount, 500);
});
test('named-day dates and last weekdays are parsed as single dates', async () => {
  const f = fixture();
  assert.equal((await f.ask('I spent 500 on lunch using Cash on 14 November 2026')).expense.date, '2026-11-14');
  const r = await f.ask('Show expenses last Friday');
  assert.equal(r.result.scope.start, '2026-11-13');
  assert.equal(r.result.scope.end, '2026-11-13');
});
test('month-first dates preserve an explicitly requested historical year', async () => {
  const f = fixture();
  assert.equal((await f.ask('I spent 500 on lunch using Cash on November 14, 2025')).expense.date, '2025-11-14');
});
test('unsupported income and refunds cannot accidentally become expenses', async () => {
  const f = fixture();
  await f.ask('Record 500 refund using Cash');
  await f.ask('I received 500 salary');
  assert.equal(f.writes.length, 0);
});
test('invalid calendar dates and conflicting currency/type never create expenses', async () => {
  for (const message of ['I spent 500 on lunch using Cash on 2026-02-30', 'I spent USD 500 on lunch using Cash', 'I spent 500 on lunch using Cash credit card']) {
    const f = fixture();
    await f.ask(message);
    assert.equal(f.writes.length, 0);
  }
});
test('decimal punctuation is handled without truncation or exponent coercion', async () => {
  const f = fixture();
  assert.equal((await f.ask('I spent .50 on lunch using Cash.')).expense.amount, .5);
  for (const amount of ['1.2.3', '1e3']) {
    const other = fixture();
    await other.ask(`I spent ${amount} on lunch using Cash`);
    assert.equal(other.writes.length, 0);
  }
});
test('bulk clarification changes only the ambiguous item, preserving the other method', async () => {
  const f = fixture();
  const first = await f.ask('I paid 200 for lunch using Cash and 80 for a cab using ICICI Sapphire');
  assert.equal(first.clarification.field, 'paymentMethod');
  await f.ask('Unknown');
  const preview = await f.ask('Personal UPI');
  assert.equal(preview.clarification.field, 'confirmation');
  const saved = await f.ask('Save all');
  assert.deepEqual(saved.expenses.map(item => item.paymentMethodId), ['cash', 'upi']);
});
test('analysis context expires and does not cross time-zone boundaries implicitly', async () => {
  const f = fixture();
  await f.ask('Show food expenses this month');
  f.setNow('2026-11-15T07:01:00Z');
  const r = await f.ask('Only Personal UPI');
  assert.notEqual(r.result?.summary?.total, 450);
});
test('explicit month comparisons and explanatory follow-ups preserve the two scopes', async () => {
  const f = fixture();
  const r = await f.ask('Compare food spending in October 2026 with September 2026');
  assert.equal(r.result.scope.start, '2026-10-01');
  assert.equal(r.result.comparison.scope.start, '2026-09-01');
  assert.equal(r.result.comparison.current.total, 2700);
  const why = await f.ask('Why the change?');
  assert.equal(why.result.scope.start, '2026-10-01');
  assert.equal(why.result.comparison.scope.start, '2026-09-01');
});
test('a fresh comparison subject does not inherit an unrelated merchant or card', async () => {
  const f = fixture();
  await f.ask('Show Zomato expenses using Personal UPI this month');
  const r = await f.ask('Compare travel spending this month with last month');
  assert.equal(r.result.filters.merchant, null);
  assert.equal(r.result.filters.paymentMethodName, null);
  assert.equal(r.result.comparison.current.total, 200);
});
test('a period follow-up shifts a comparison and only-threshold replaces the prior amount bounds', async () => {
  const f = fixture();
  await f.ask('Compare food spending this month with last month');
  const r = await f.ask('And last month?');
  assert.equal(r.result.scope.start, '2026-10-01');
  assert.equal(r.result.comparison.scope.start, '2026-09-01');
  await f.ask('Show expenses above 1000 this month');
  const below = await f.ask('Only below 500');
  assert.equal(below.result.summary.total, 950);
});
test('stable write keys survive a new assistant instance after a response is lost', async () => {
  const f = fixture(), options = { requestId: 'restart-retry-1234' }, command = 'I spent 500 on lunch using Cash';
  const first = await f.ask(command, options);
  const fresh = createAssistant({ now: () => fixedNow, generatePlan: async () => { throw new Error('Offline'); } });
  const replay = await fresh(f.store, 'alice', command, options);
  assert.equal(replay.expense.id, first.expense.id);
  assert.equal(f.writes.length, 1);
});
test('a transport error after committing an expense cannot duplicate it on retry', async () => {
  const f = fixture(), create = f.store.createExpense;
  let failed = false;
  f.store.createExpense = async (...args) => {
    const saved = await create(...args);
    if (!failed) {
      failed = true;
      throw new Error('Response lost after commit');
    }
    return saved;
  };
  const command = 'I spent 500 on lunch using Cash', options = { requestId: 'lost-response-1234' };
  await assert.rejects(f.ask(command, options));
  const r = await f.ask(command, options);
  assert.equal(r.expense.amount, 500);
  assert.equal(f.writes.length, 1);
});
test('two overlapping payment method names can be compared without mixing accounts', async () => {
  const f = fixture();
  const r = await f.ask('Compare HDFC with HDFC Millennia spending this month');
  assert.equal(r.result.filters.paymentMethodName, 'HDFC');
  assert.equal(r.result.comparison.paymentMethodName, 'HDFC Millennia');
  assert.equal(r.result.comparison.current.total, 300);
  assert.equal(r.result.comparison.previous.total, 1800);
  assert.equal(r.result.comparison.scope.start, r.result.scope.start);
  const previous = await f.ask('And last month?');
  assert.equal(previous.result.scope.start, '2026-10-01');
  assert.equal(previous.result.comparison.current.total, 800);
  assert.equal(previous.result.comparison.previous.total, 1800);
});
test('daily allowance is calculated from the remaining tracked budget, never a bank balance', async () => {
  const r = await fixture().ask('How much can I spend per day on food this month?');
  assert.equal(r.result.budgetSummary.remaining, 150);
  assert.equal(r.result.budgetSummary.daysRemaining, 16);
  assert.equal(r.result.budgetSummary.dailyAllowance, 9.37);
  assert.match(r.response, /excludes unbudgeted/);
});
test('conditional datastore updates and deletes reject stale versions', async () => {
  const store = createDataStore('memory');
  const method = (await store.listPaymentMethods('conditional-test'))[0];
  const input = { amount: 12, category: 'Other', paymentMethodId: method.id, paymentMethodName: method.name, source: method.type, date: '2026-11-15' };
  const first = await store.createExpense('conditional-test', input);
  const changed = await store.updateExpense('conditional-test', first.id, { ...input, amount: 99 });
  await assert.rejects(store.updateExpense('conditional-test', first.id, input, first), error => error.statusCode === 409);
  await assert.rejects(store.deleteExpense('conditional-test', first.id, first), error => error.statusCode === 409);
  await store.deleteExpense('conditional-test', first.id, changed);
});
test('a deleted idempotent expense cannot be recreated by an old retry', async () => {
  const store = createDataStore('memory'), user = 'deleted-retry';
  const method = (await store.listPaymentMethods(user))[0];
  const input = { amount: 12, category: 'Other', paymentMethodId: method.id, paymentMethodName: method.name, source: method.type, date: '2026-11-15' };
  const saved = await store.createExpense(user, input, 'permanent-retry-key');
  await store.deleteExpense(user, saved.id);
  await assert.rejects(store.createExpense(user, input, 'permanent-retry-key'), error => error.statusCode === 409);
});
test('HTTP chat route validates and forwards context, versioning and request IDs', async () => {
  const f = fixture();
  const assistant = createAssistant({ now: () => fixedNow, generatePlan: async () => { throw new Error('Offline'); } });
  const app = express();
  app.use(express.json());
  app.use((request, _response, next) => { request.userId = request.headers['x-test-user'] || 'alice'; next(); });
  app.use('/api/chat', createChatRouter(f.store, 'unused', assistant));
  app.use((error, _request, response, _next) => response.status(error.statusCode || 400).json({ message: error.message }));
  const server = createServer(app);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/chat`;
    const send = (body, user = 'alice') => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-test-user': user }, body: JSON.stringify(body) });
    const first = await send({ message: 'Show food expenses this month', conversationId: 'api-thread', responseVersion: 2, timeZone: 'Asia/Kolkata' });
    assert.equal(first.status, 200);
    assert.equal((await first.json()).context.conversationId, 'api-thread');
    const follow = await send({ message: 'Only Personal UPI', conversationId: 'api-thread' });
    assert.equal((await follow.json()).result.summary.total, 450);
    const payload = { message: 'I spent 500 on lunch using Cash', requestId: 'http-request-1234' };
    const saved = await (await send(payload)).json(), replay = await (await send(payload)).json();
    assert.equal(saved.expense.id, replay.expense.id);
    assert.equal((await send({ message: '   ' })).status, 400);
    assert.equal((await send({ message: 'Show expenses', timeZone: 'invalid' })).status, 400);
  }
  finally {
    await new Promise(resolve => server.close(resolve));
  }
});
test('datastore idempotency keys replay one expense and reject mismatched contents', async () => {
  const store = createDataStore('memory');
  const method = (await store.listPaymentMethods('isolated-test-user'))[0];
  const input = { amount: 12.34, category: 'Other', paymentMethodId: method.id, paymentMethodName: method.name, source: method.type, date: '2026-11-15' };
  const first = await store.createExpense('isolated-test-user', input, 'test-key');
  const second = await store.createExpense('isolated-test-user', input, 'test-key');
  assert.equal(first.id, second.id);
  await assert.rejects(store.createExpense('isolated-test-user', { ...input, amount: 99 }, 'test-key'), error => error.statusCode === 409);
  assert.notEqual((await store.createExpense('other-test-user', input, 'test-key')).id, first.id);
});
