const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getRankedCategories, getBudgetChartSeries } = require('../node_modules/.cache/wallet-wise-budget-tests/utils/budget-analytics.js');
const categories = [{ id:'a',name:'Food',includeInMonthlyBudget:true },{id:'b',name:'Shopping',includeInMonthlyBudget:true},{id:'c',name:'Transfers',includeInMonthlyBudget:false}];
const expenses = [{ category:'Food',amount:100,date:'2026-11-01' },{category:'Food',amount:50,date:'2026-11-08'},{category:'Shopping',amount:300,date:'2026-11-12'},{category:'Transfers',amount:50,date:'2026-11-04'},{category:'Food',amount:900,date:'2026-10-10'}];
test('category ranking uses selected month and retains excluded categories', () => {
  const rows=getRankedCategories(categories,expenses,'2026-11');
  assert.deepEqual(rows.map((item)=>[item.name,item.spent]),[['Shopping',300],['Food',150],['Transfers',50]]);
  assert.equal(rows[0].share,60);
  assert.equal(rows[2].includeInMonthlyBudget,false);
});
test('sorting supports lowest spend and alphabetical order', () => {
  assert.deepEqual(getRankedCategories(categories,expenses,'2026-11','lowest').map((item)=>item.name),['Transfers','Food','Shopping']);
  assert.deepEqual(getRankedCategories(categories,expenses,'2026-11','name').map((item)=>item.name),['Food','Shopping','Transfers']);
});
test('zero-spend categories produce zero fills and stable alphabetical ties', () => {
  const rows=getRankedCategories(categories,[],'2026-11');
  assert.deepEqual(rows.map((item)=>item.name),['Food','Shopping','Transfers']);
  assert.ok(rows.every((item)=>item.share===0 && item.spent===0));
});
test('chart has six calendar months ending in selected month and fills gaps with zero', () => {
  const series=getBudgetChartSeries(expenses,'2026-11');
  assert.deepEqual(series.map((item)=>item.key),['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11']);
  assert.deepEqual(series.map((item)=>item.value),[0,0,0,0,900,500]);
});
test('chart month window crosses year boundaries correctly', () => {
  assert.deepEqual(getBudgetChartSeries([],'2026-02').map((item)=>item.key),['2025-09','2025-10','2025-11','2025-12','2026-01','2026-02']);
});
