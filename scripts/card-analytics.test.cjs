const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getCardDateRange, getCardExpenses, getPaymentExpenses } = require('../node_modules/.cache/wallet-wise-card-tests/utils/card-analytics.js');
const today = new Date(2026, 10, 14, 12);
const cards = [
  { id: 'a', type: 'credit_card', billingCycleDay: 10 },
  { id: 'b', type: 'credit_card', billingCycleDay: 20 },
  { id: 'c', type: 'credit_card', billingCycleDay: null },
  { id: 'cash', type: 'cash' },
];
const custom = { start: '2026-10-01', end: '2026-11-14' };
const expense = (id, card, date) => ({ id, paymentMethodId: card, date, amount: 100 });
const records = [expense('a-old', 'a', '2026-10-25'), expense('b-current', 'b', '2026-10-25'), expense('a-current', 'a', '2026-11-12'), expense('future', 'b', '2026-11-15'), expense('no-cycle', 'c', '2026-11-02'), expense('cash', 'cash', '2026-11-02')];
const ids = (rows) => rows.map((row) => row.id);
test('all-card cycle totals respect each card’s own closing day', () => {
  assert.deepEqual(ids(getCardExpenses(records, cards, 'all', 'current-cycle', '2026-11', custom, today)), ['b-current', 'a-current']);
});
test('selecting a particular card excludes other cards and future expenses', () => {
  assert.deepEqual(ids(getCardExpenses(records, cards, 'a', 'month', '2026-11', custom, today)), ['a-current']);
});
test('calendar month includes unconfigured credit cards, but never cash', () => {
  assert.deepEqual(ids(getCardExpenses(records, cards, 'all', 'month', '2026-11', custom, today)), ['a-current', 'no-cycle']);
});
test('closing day belongs to the cycle ending that day', () => {
  assert.deepEqual(getCardDateRange(cards[0], 'current-cycle', '2026-11', custom, new Date(2026,10,10,12)), { start: '2026-10-11', end: '2026-11-10' });
  assert.deepEqual(getCardDateRange(cards[0], 'previous-cycle', '2026-11', custom, today), { start: '2026-10-11', end: '2026-11-10' });
});
test('custom date endpoints are inclusive', () => {
  const rows = [expense('start','a','2026-10-01'), expense('end','a','2026-11-14'), expense('outside','a','2026-09-30')];
  assert.deepEqual(ids(getCardExpenses(rows,cards,'a','custom','2026-11',custom,today)), ['start','end']);
});
test('invalid ranges and missing closing days produce no misleading totals', () => {
  assert.equal(getCardDateRange(cards[2], 'current-cycle', '2026-11', custom, today), null);
  assert.deepEqual(getCardExpenses(records,cards,'all','custom','2026-11',{start:'2026-11-14',end:'2026-10-01'},today), []);
});

test('Payments calendar totals include cash as well as credit cards', () => {
  assert.deepEqual(ids(getPaymentExpenses(records,cards,'all','month','2026-11',custom,today)), ['a-current','no-cycle','cash']);
});
test('Payments can filter an individual cash wallet', () => {
  assert.deepEqual(ids(getPaymentExpenses(records,cards,'cash','month','2026-11',custom,today)), ['cash']);
});
test('non-credit methods never receive a credit-card billing cycle', () => {
  assert.equal(getCardDateRange({id:'cash',type:'cash',billingCycleDay:10},'current-cycle','2026-11',custom,today),null);
});
