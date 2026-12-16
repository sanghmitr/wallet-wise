import assert from 'node:assert/strict';
import test from 'node:test';
import { createDataStore, resolveBudgetsForMonth } from '../dist/lib/data-store.js';

test('resolveBudgetsForMonth carries prior budgets forward across consecutive and skipped months', () => {
  const stored = [
    {
      id: 'b1',
      category: 'Food & Dining',
      limit: 5000,
      month: '2025-10',
      createdAt: '2025-10-01T00:00:00Z',
    },
    {
      id: 'b2',
      category: 'Travel',
      limit: 2000,
      month: '2025-10',
      createdAt: '2025-10-01T00:00:00Z',
    },
  ];

  // Prior month before any budgets were set remains empty
  assert.deepEqual(resolveBudgetsForMonth(stored, '2025-09'), []);

  // Subsequent and skipped months inherit the latest limits stamped with the requested month
  const dec = resolveBudgetsForMonth(stored, '2025-12');
  assert.deepEqual(
    dec.map(({ category, limit, month }) => ({ category, limit, month })),
    [
      { category: 'Food & Dining', limit: 5000, month: '2025-12' },
      { category: 'Travel', limit: 2000, month: '2025-12' },
    ],
  );
});

test('editing a carried-forward budget only affects that month and future months', async () => {
  const store = createDataStore('memory');
  const userId = 'carry-forward-user';

  await store.upsertBudget(userId, {
    category: 'Food & Dining',
    month: '2025-11',
    limit: 5000,
  });
  await store.upsertBudget(userId, {
    category: 'Travel',
    month: '2025-11',
    limit: 2000,
  });

  // Override Food & Dining in December, keep Travel carried forward
  await store.upsertBudget(userId, {
    category: 'Food & Dining',
    month: '2025-12',
    limit: 6500,
  });

  const dec = await store.listBudgets(userId, '2025-12');
  assert.deepEqual(
    dec.map(({ category, limit, month }) => ({ category, limit, month })),
    [
      { category: 'Food & Dining', limit: 6500, month: '2025-12' },
      { category: 'Travel', limit: 2000, month: '2025-12' },
    ],
  );

  // November stays unchanged
  const nov = await store.listBudgets(userId, '2025-11');
  assert.deepEqual(
    nov.map(({ category, limit, month }) => ({ category, limit, month })),
    [
      { category: 'Food & Dining', limit: 5000, month: '2025-11' },
      { category: 'Travel', limit: 2000, month: '2025-11' },
    ],
  );

  // January carries forward the updated Food & Dining limit and Travel limit
  const jan = await store.listBudgets(userId, '2026-01');
  assert.deepEqual(
    jan.map(({ category, limit, month }) => ({ category, limit, month })),
    [
      { category: 'Food & Dining', limit: 6500, month: '2026-01' },
      { category: 'Travel', limit: 2000, month: '2026-01' },
    ],
  );
});

test('setting a budget limit to 0 clears it for that month and stops older values from carrying forward', async () => {
  const store = createDataStore('memory');
  const userId = 'clear-budget-user';

  await store.upsertBudget(userId, {
    category: 'Food & Dining',
    month: '2025-10',
    limit: 4000,
  });
  await store.upsertBudget(userId, {
    category: 'Travel',
    month: '2025-10',
    limit: 2500,
  });

  // Remove Travel limit in November
  await store.upsertBudget(userId, {
    category: 'Travel',
    month: '2025-11',
    limit: 0,
  });

  const dec = await store.listBudgets(userId, '2025-12');
  assert.deepEqual(
    dec.map(({ category, limit, month }) => ({ category, limit, month })),
    [{ category: 'Food & Dining', limit: 4000, month: '2025-12' }],
  );

  // October still retains its historical Travel limit
  const oct = await store.listBudgets(userId, '2025-10');
  assert.deepEqual(
    oct.map(({ category, limit, month }) => ({ category, limit, month })),
    [
      { category: 'Food & Dining', limit: 4000, month: '2025-10' },
      { category: 'Travel', limit: 2500, month: '2025-10' },
    ],
  );
});
