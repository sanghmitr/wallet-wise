const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSpendingInsights } = require('../node_modules/.cache/wallet-wise-insight-tests/utils/spending-insights.js');
const day = (value) => new Date(`${value}T00:00:00`);
const expense = (date, amount, method = 'a', name = 'Card') => ({ id: `${date}-${amount}`, date, amount, paymentMethodId: method, paymentMethodName: name });

test('daily average includes quiet days and active days are not double-counted', () => {
  const result = getSpendingInsights([expense('2026-11-01', 100), expense('2026-11-01', 50), expense('2026-11-03', 150)], day('2026-11-01'), day('2026-11-03'));
  assert.equal(result.days, 3);
  assert.equal(result.activeDays, 2);
  assert.equal(result.average, 100);
  assert.equal(result.biggest.amount, 150);
  assert.deepEqual(result.series.map((item) => item.value), [150, 0, 150]);
});
test('range endpoints are inclusive and outside expenses never affect the story', () => {
  const result = getSpendingInsights([expense('2026-10-31', 999), expense('2026-11-01', 10), expense('2026-11-03', 20), expense('2026-11-04', 999)], day('2026-11-01'), day('2026-11-03'));
  assert.equal(result.total, 30);
  assert.equal(result.biggest.amount, 20);
});
test('payment methods with the same nickname remain distinct by ID', () => {
  const result = getSpendingInsights([expense('2026-11-01', 100, 'a'), expense('2026-11-01', 300, 'b')], day('2026-11-01'), day('2026-11-01'));
  assert.equal(result.methods.length, 2);
  assert.equal(result.methods[0].id, 'b');
});
test('long custom ranges have bounded chart points without losing any spending', () => {
  const result = getSpendingInsights([expense('2025-01-01', 10), expense('2025-12-31', 20), expense('2026-12-31', 30)], day('2025-01-01'), day('2026-12-31'));
  assert.ok(result.series.length <= 60);
  assert.equal(result.series.reduce((sum, item) => sum + item.value, 0), 60);
  assert.equal(result.days, 730);
});
test('empty and invalid dates produce truthful empty states', () => {
  const empty = getSpendingInsights([], day('2026-11-01'), day('2026-11-03'));
  assert.equal(empty.average, 0);
  assert.equal(empty.biggest, null);
  assert.equal(empty.activeDays, 0);
  assert.equal(getSpendingInsights([], day('2026-11-03'), day('2026-11-01')), null);
  assert.equal(getSpendingInsights([], new Date('invalid'), day('2026-11-03')), null);
});
