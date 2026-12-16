import { createHash, randomUUID } from 'node:crypto';
import {
  endOfMonth,
  format,
  isAfter,
  isBefore,
  parseISO,
  startOfMonth,
  subDays,
} from 'date-fns';
import type { Firestore } from 'firebase-admin/firestore';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';
import { getFirestoreClient } from './firebase.js';
import type {
  Budget,
  BudgetInput,
  Category,
  CategoryInput,
  CurrencyCode,
  Expense,
  ExpenseFilters,
  ExpenseInput,
  PaymentMethod,
  PaymentMethodInput,
  PaymentSource,
  ThemePreference,
  UserSettings,
  UserSettingsInput,
} from '../types/domain.js';

interface UserData {
  expenses: Expense[];
  categories: Category[];
  budgets: Budget[];
  paymentMethods: PaymentMethod[];
  settings: UserSettings;
}

function assertSameExpenseInput(expense: Expense, input: ExpenseInput) {
  const fields: Array<keyof ExpenseInput> = ['amount', 'category', 'paymentMethodId', 'paymentMethodName', 'source', 'date', 'merchant', 'note'];
  if (fields.some((field) => (expense[field] ?? null) !== (input[field] ?? null))) {
    throw new AppError(409, 'This expense request was already used with different values.');
  }
}

export interface DataStore {
  listExpenses(userId: string, filters?: ExpenseFilters): Promise<Expense[]>;
  createExpense(userId: string, input: ExpenseInput, idempotencyKey?: string): Promise<Expense>;
  updateExpense(userId: string, expenseId: string, input: ExpenseInput, expected?: Expense): Promise<Expense>;
  deleteExpense(userId: string, expenseId: string, expected?: Expense): Promise<void>;
  listCategories(userId: string): Promise<Category[]>;
  createCategory(userId: string, input: CategoryInput): Promise<Category>;
  updateCategory(userId: string, categoryId: string, input: CategoryInput): Promise<Category>;
  deleteCategory(userId: string, categoryId: string): Promise<void>;
  listBudgets(userId: string, month?: string): Promise<Budget[]>;
  upsertBudget(userId: string, input: BudgetInput): Promise<Budget>;
  listPaymentMethods(userId: string): Promise<PaymentMethod[]>;
  createPaymentMethod(userId: string, input: PaymentMethodInput): Promise<PaymentMethod>;
  updatePaymentMethod(
    userId: string,
    paymentMethodId: string,
    input: PaymentMethodInput,
  ): Promise<PaymentMethod>;
  deletePaymentMethod(userId: string, paymentMethodId: string): Promise<void>;
  getSettings(userId: string): Promise<UserSettings>;
  updateSettings(userId: string, input: UserSettingsInput): Promise<UserSettings>;
}

const defaultCategories: Array<Omit<Category, 'id' | 'createdAt'>> = [
  {
    name: 'Food & Dining',
    icon: 'restaurant',
    color: '#bf7b77',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Groceries',
    icon: 'shopping_cart',
    color: '#a79892',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Travel',
    icon: 'directions_car',
    color: '#7a8799',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Leisure',
    icon: 'movie',
    color: '#7a778f',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Rent & Utilities',
    icon: 'home_work',
    color: '#5f5e5e',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Shopping',
    icon: 'shopping_bag',
    color: '#8d847f',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Health',
    icon: 'medical_services',
    color: '#b56d69',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
  {
    name: 'Other',
    icon: 'inventory_2',
    color: '#8c8a84',
    includeInMonthlyBudget: true,
    isDefault: true,
  },
];

const defaultPaymentMethods: Array<Omit<PaymentMethod, 'id' | 'createdAt'>> = [
  { name: 'Cash', type: 'cash', isDefault: true },
];

const defaultSettings: UserSettingsInput = {
  currency: 'INR',
  theme: 'dark',
};

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function createDefaultCategories() {
  return defaultCategories.map((category) => ({
    ...category,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  }));
}

function normalizeCategory(
  category: Category | (Partial<Category> & Pick<Category, 'name' | 'icon' | 'color'>),
) {
  return {
    ...category,
    includeInMonthlyBudget: category.includeInMonthlyBudget ?? true,
  } as Category;
}

function createDefaultPaymentMethods() {
  return defaultPaymentMethods.map((paymentMethod) => ({
    ...paymentMethod,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  }));
}

function mergeMissingDefaultCategories(categories: Category[]) {
  const normalizedCategories = categories.map((category) => normalizeCategory(category));
  const existingNames = new Set(
    normalizedCategories.map((category) => normalizeName(category.name)),
  );
  const missing = defaultCategories
    .filter((category) => !existingNames.has(normalizeName(category.name)))
    .map((category) => ({
      ...category,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    }));

  return missing.length ? [...normalizedCategories, ...missing] : normalizedCategories;
}

function mergeMissingDefaultPaymentMethods(paymentMethods: PaymentMethod[]) {
  return paymentMethods.length ? paymentMethods : createDefaultPaymentMethods();
}

function normalizePaymentMethod(
  paymentMethod: PaymentMethod | (Partial<PaymentMethod> & { type: PaymentSource }),
) {
  const normalizedBillingCycleDay =
    paymentMethod.type === 'credit_card' &&
    typeof paymentMethod.billingCycleDay === 'number' &&
    Number.isFinite(paymentMethod.billingCycleDay)
      ? Math.min(Math.max(Math.trunc(paymentMethod.billingCycleDay), 1), 28)
      : null;

  return {
    ...paymentMethod,
    billingCycleDay: normalizedBillingCycleDay,
  } as PaymentMethod;
}

function getDefaultPaymentMethodByType(
  paymentMethods: PaymentMethod[],
  type: PaymentSource,
) {
  return (
    paymentMethods.find((paymentMethod) => paymentMethod.type === type) ??
    paymentMethods[0]
  );
}

function createDemoExpenses(paymentMethods: PaymentMethod[]): Expense[] {
  const today = new Date();
  const currentMonth = format(today, 'yyyy-MM');
  const upi = getDefaultPaymentMethodByType(paymentMethods, 'upi');
  const credit = getDefaultPaymentMethodByType(paymentMethods, 'credit_card');
  const debit = getDefaultPaymentMethodByType(paymentMethods, 'debit_card');
  const cash = getDefaultPaymentMethodByType(paymentMethods, 'cash');

  const expenses: Expense[] = [
    {
      id: randomUUID(),
      amount: 450,
      category: 'Food & Dining',
      paymentMethodId: upi.id,
      paymentMethodName: upi.name,
      source: upi.type,
      date: `${currentMonth}-02`,
      note: 'Zomato dinner',
      merchant: 'Zomato',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 1540,
      category: 'Groceries',
      paymentMethodId: credit.id,
      paymentMethodName: credit.name,
      source: credit.type,
      date: `${currentMonth}-06`,
      note: 'Blue Tokai coffee beans',
      merchant: 'Blue Tokai',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 420,
      category: 'Travel',
      paymentMethodId: upi.id,
      paymentMethodName: upi.name,
      source: upi.type,
      date: `${currentMonth}-08`,
      note: 'Uber trip',
      merchant: 'Uber',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 2850,
      category: 'Shopping',
      paymentMethodId: credit.id,
      paymentMethodName: credit.name,
      source: credit.type,
      date: `${currentMonth}-12`,
      note: 'Apartment essentials',
      merchant: 'IKEA',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 4999,
      category: 'Rent & Utilities',
      paymentMethodId: debit.id,
      paymentMethodName: debit.name,
      source: debit.type,
      date: `${currentMonth}-14`,
      note: 'Electricity bill',
      merchant: 'BESCOM',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 900,
      category: 'Leisure',
      paymentMethodId: cash.id,
      paymentMethodName: cash.name,
      source: cash.type,
      date: `${currentMonth}-15`,
      note: 'Movie night',
      merchant: 'PVR',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 680,
      category: 'Health',
      paymentMethodId: debit.id,
      paymentMethodName: debit.name,
      source: debit.type,
      date: `${currentMonth}-17`,
      note: 'Pharmacy order',
      merchant: 'Apollo Pharmacy',
      createdAt: today.toISOString(),
    },
    {
      id: randomUUID(),
      amount: 760,
      category: 'Travel',
      paymentMethodId: upi.id,
      paymentMethodName: upi.name,
      source: upi.type,
      date: format(subDays(today, 32), 'yyyy-MM-dd'),
      note: 'Airport metro',
      merchant: 'Metro',
      createdAt: today.toISOString(),
    },
  ];

  return expenses.sort((left, right) => right.date.localeCompare(left.date));
}

function createDemoBudgets() {
  const month = format(new Date(), 'yyyy-MM');

  return [
    { id: randomUUID(), category: 'Food & Dining', limit: 6000, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Groceries', limit: 4500, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Travel', limit: 3500, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Leisure', limit: 2500, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Rent & Utilities', limit: 12000, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Shopping', limit: 5000, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Health', limit: 2000, month, createdAt: new Date().toISOString() },
    { id: randomUUID(), category: 'Other', limit: 2500, month, createdAt: new Date().toISOString() },
  ];
}

const monthPattern = /^\d{4}-\d{2}$/;

/**
 * Resolves effective category budgets for a given calendar month by carrying
 * forward each category's most recent limit from prior months unless overridden
 * (including explicitly cleared with a 0 limit) in a later month up to `month`.
 */
export function resolveBudgetsForMonth(
  budgets: Budget[],
  month?: string,
): Budget[] {
  if (!month) {
    return budgets;
  }

  if (!monthPattern.test(month)) {
    return budgets.filter((budget) => budget.month === month);
  }

  const latestByCategory = new Map<string, Budget>();

  for (const budget of budgets) {
    if (!monthPattern.test(budget.month) || budget.month > month) {
      continue;
    }

    const current = latestByCategory.get(budget.category);
    if (
      !current ||
      budget.month > current.month ||
      (budget.month === current.month &&
        (budget.createdAt || '') >= (current.createdAt || ''))
    ) {
      latestByCategory.set(budget.category, budget);
    }
  }

  return Array.from(latestByCategory.values())
    .filter((budget) => budget.limit > 0)
    .map((budget) => (budget.month === month ? budget : { ...budget, month }))
    .sort((left, right) => left.category.localeCompare(right.category));
}

function matchesFilters(expense: Expense, filters?: ExpenseFilters) {
  if (!filters) {
    return true;
  }

  if (filters.category && expense.category !== filters.category) {
    return false;
  }

  if (
    filters.paymentMethodId &&
    filters.paymentMethodId !== 'all' &&
    expense.paymentMethodId !== filters.paymentMethodId
  ) {
    return false;
  }

  if (filters.source && expense.source !== filters.source && expense.paymentMethodName !== filters.source) {
    return false;
  }

  const date = parseISO(expense.date);

  if (filters.startDate && isBefore(date, parseISO(filters.startDate))) {
    return false;
  }

  if (filters.endDate && isAfter(date, parseISO(filters.endDate))) {
    return false;
  }

  return true;
}

function normalizeLegacyExpense(
  expense: Expense | (Partial<Expense> & { source?: PaymentSource }),
  paymentMethods: PaymentMethod[],
) {
  if (
    expense.paymentMethodId &&
    expense.paymentMethodName &&
    expense.source &&
    paymentMethods.some((paymentMethod) => paymentMethod.id === expense.paymentMethodId)
  ) {
    return expense as Expense;
  }

  const fallbackType = expense.source || 'cash';
  const fallbackMethod = getDefaultPaymentMethodByType(paymentMethods, fallbackType);

  return {
    id: expense.id || randomUUID(),
    amount: expense.amount || 0,
    category: expense.category || 'Other',
    paymentMethodId: fallbackMethod.id,
    paymentMethodName: fallbackMethod.name,
    source: fallbackMethod.type,
    date: expense.date || format(new Date(), 'yyyy-MM-dd'),
    note: expense.note,
    merchant: expense.merchant,
    createdAt: expense.createdAt || new Date().toISOString(),
  } satisfies Expense;
}

function normalizeSettings(
  settings?: Partial<UserSettings> | null,
): UserSettings {
  return {
    currency: (settings?.currency as CurrencyCode | undefined) || defaultSettings.currency,
    theme: (settings?.theme as ThemePreference | undefined) || defaultSettings.theme,
    updatedAt:
      typeof settings?.updatedAt === 'string'
        ? settings.updatedAt
        : new Date().toISOString(),
  };
}

class MemoryStore implements DataStore {
  private users = new Map<string, UserData>();
  private expenseRequests = new Set<string>();

  private getUserData(userId: string): UserData {
    const existing = this.users.get(userId);

    if (existing) {
      existing.categories = mergeMissingDefaultCategories(existing.categories);
      existing.paymentMethods = mergeMissingDefaultPaymentMethods(
        existing.paymentMethods,
      ).map((paymentMethod) => normalizePaymentMethod(paymentMethod));
      existing.settings = normalizeSettings(existing.settings);
      existing.expenses = existing.expenses.map((expense) =>
        normalizeLegacyExpense(expense, existing.paymentMethods),
      );
      return existing;
    }

    const paymentMethods = createDefaultPaymentMethods();
    const created: UserData = {
      categories: createDefaultCategories(),
      paymentMethods,
      expenses: createDemoExpenses(paymentMethods),
      budgets: createDemoBudgets(),
      settings: normalizeSettings(),
    };

    this.users.set(userId, created);
    return created;
  }

  async listExpenses(userId: string, filters?: ExpenseFilters) {
    return this.getUserData(userId).expenses.filter((expense) =>
      matchesFilters(expense, filters),
    );
  }

  async createExpense(userId: string, input: ExpenseInput, idempotencyKey?: string) {
    const data = this.getUserData(userId);
    const id = idempotencyKey ? createHash('sha256').update(`${userId}:${idempotencyKey}`).digest('hex') : randomUUID();
    const existing = data.expenses.find((expense) => expense.id === id);
    if (idempotencyKey && this.expenseRequests.has(id) && !existing) throw new AppError(409, 'This expense request was already completed and its expense was removed.');
    if (existing) {
      assertSameExpenseInput(existing, input);
      return existing;
    }
    const expense: Expense = {
      id,
      ...input,
      createdAt: new Date().toISOString(),
    };

    data.expenses.unshift(expense);
    if (idempotencyKey) this.expenseRequests.add(id);
    return expense;
  }

  async updateExpense(userId: string, expenseId: string, input: ExpenseInput, expected?: Expense) {
    const data = this.getUserData(userId);
    const current = data.expenses.find((expense) => expense.id === expenseId);

    if (!current) {
      throw new Error('Expense not found');
    }
    if (expected) assertSameExpenseInput(current, expected);

    const updated = { ...current, ...input };
    data.expenses = data.expenses.map((expense) =>
      expense.id === expenseId ? updated : expense,
    );

    return updated;
  }

  async deleteExpense(userId: string, expenseId: string, expected?: Expense) {
    const data = this.getUserData(userId);
    if (expected) {
      const current = data.expenses.find((expense) => expense.id === expenseId);
      if (!current) throw new AppError(409, 'This expense has already changed.');
      assertSameExpenseInput(current, expected);
    }
    data.expenses = data.expenses.filter((expense) => expense.id !== expenseId);
  }

  async listCategories(userId: string) {
    return this.getUserData(userId).categories.sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }

  async createCategory(userId: string, input: CategoryInput) {
    const category: Category = {
      id: randomUUID(),
      ...input,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };

    const data = this.getUserData(userId);
    const normalized = normalizeCategory(category);
    data.categories.push(normalized);
    return normalized;
  }

  async updateCategory(userId: string, categoryId: string, input: CategoryInput) {
    const data = this.getUserData(userId);
    const current = data.categories.find((category) => category.id === categoryId);

    if (!current) {
      throw new Error('Category not found');
    }

    const updated = normalizeCategory({ ...current, ...input });
    data.categories = data.categories.map((category) =>
      category.id === categoryId ? updated : category,
    );

    return updated;
  }

  async deleteCategory(userId: string, categoryId: string) {
    const data = this.getUserData(userId);
    const category = data.categories.find((item) => item.id === categoryId);

    if (!category) {
      throw new AppError(404, 'Category not found');
    }

    const isReferenced = data.expenses.some(
      (expense) => expense.category === category.name,
    );

    if (isReferenced) {
      throw new AppError(
        400,
        'This category is used by one or more transactions and cannot be deleted yet.',
      );
    }

    data.categories = data.categories.filter((category) => category.id !== categoryId);
  }

  async listBudgets(userId: string, month?: string) {
    return resolveBudgetsForMonth(this.getUserData(userId).budgets, month);
  }

  async upsertBudget(userId: string, input: BudgetInput) {
    const data = this.getUserData(userId);
    const existing = data.budgets.find(
      (budget) => budget.category === input.category && budget.month === input.month,
    );

    if (existing) {
      existing.limit = input.limit;
      return existing;
    }

    const created: Budget = {
      id: randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };
    data.budgets.push(created);
    return created;
  }

  async listPaymentMethods(userId: string) {
    return this.getUserData(userId).paymentMethods.sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }

  async createPaymentMethod(userId: string, input: PaymentMethodInput) {
    const paymentMethod: PaymentMethod = {
      id: randomUUID(),
      ...input,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };

    const data = this.getUserData(userId);
    const normalized = normalizePaymentMethod(paymentMethod);
    data.paymentMethods.push(normalized);
    return normalized;
  }

  async updatePaymentMethod(
    userId: string,
    paymentMethodId: string,
    input: PaymentMethodInput,
  ) {
    const data = this.getUserData(userId);
    const current = data.paymentMethods.find(
      (paymentMethod) => paymentMethod.id === paymentMethodId,
    );

    if (!current) {
      throw new Error('Payment method not found');
    }

    const updated = normalizePaymentMethod({ ...current, ...input });
    data.paymentMethods = data.paymentMethods.map((paymentMethod) =>
      paymentMethod.id === paymentMethodId ? updated : paymentMethod,
    );
    data.expenses = data.expenses.map((expense) =>
      expense.paymentMethodId === paymentMethodId
        ? {
            ...expense,
            paymentMethodName: updated.name,
            source: updated.type,
          }
        : expense,
    );

    return updated;
  }

  async deletePaymentMethod(userId: string, paymentMethodId: string) {
    const data = this.getUserData(userId);
    const isReferenced = data.expenses.some(
      (expense) => expense.paymentMethodId === paymentMethodId,
    );

    if (isReferenced) {
      throw new AppError(
        400,
        'This payment method is used by one or more transactions and cannot be deleted yet.',
      );
    }

    data.paymentMethods = data.paymentMethods.filter(
      (paymentMethod) => paymentMethod.id !== paymentMethodId,
    );
  }

  async getSettings(userId: string) {
    return this.getUserData(userId).settings;
  }

  async updateSettings(userId: string, input: UserSettingsInput) {
    const data = this.getUserData(userId);
    data.settings = normalizeSettings({
      ...data.settings,
      ...input,
      updatedAt: new Date().toISOString(),
    });
    return data.settings;
  }
}

class FirestoreStore implements DataStore {
  private categorySeedTasks = new Map<string, Promise<void>>();
  private paymentMethodSeedTasks = new Map<string, Promise<void>>();

  constructor(private readonly db: Firestore) {}

  private usersRef() {
    return this.db.collection('users');
  }

  private expensesRef(userId: string) {
    return this.usersRef().doc(userId).collection('expenses');
  }

  private categoriesRef(userId: string) {
    return this.usersRef().doc(userId).collection('categories');
  }

  private budgetsRef(userId: string) {
    return this.usersRef().doc(userId).collection('budgets');
  }

  private paymentMethodsRef(userId: string) {
    return this.usersRef().doc(userId).collection('paymentMethods');
  }

  private settingsRef(userId: string) {
    return this.usersRef().doc(userId).collection('settings').doc('preferences');
  }

  private mapDoc<T extends Record<string, unknown>>(id: string, data: T) {
    return {
      id,
      ...data,
      createdAt:
        typeof data.createdAt === 'string'
          ? data.createdAt
          : (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.().toISOString() ??
            new Date().toISOString(),
    };
  }

  private firestoreTimeoutMessage(action: string) {
    return [
      `Firestore request timed out while trying to ${action}.`,
      'Check that Firestore is enabled, the service account credentials are valid, and your server can reach Google Firestore.',
    ].join(' ');
  }

  private async withTimeout<T>(action: string, task: Promise<T>) {
    return Promise.race([
      task,
      new Promise<T>((_, reject) => {
        setTimeout(() => {
          reject(new Error(this.firestoreTimeoutMessage(action)));
        }, env.firestoreTimeoutMs);
      }),
    ]);
  }

  private async ensureUserDoc(userId: string) {
    await this.withTimeout(
      'prepare the Firestore user document',
      this.usersRef()
        .doc(userId)
        .set(
          {
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        ),
    );
  }

  private async ensureDefaultCategories(userId: string) {
    const existingTask = this.categorySeedTasks.get(userId);

    if (existingTask) {
      await existingTask;
      return;
    }

    const task = (async () => {
      await this.ensureUserDoc(userId);
      const snapshot = await this.withTimeout(
        'read category defaults from Firestore',
        this.categoriesRef(userId).get(),
      );
      const categoryDocs = snapshot.docs.map((doc) => ({
        ref: doc.ref,
        value: normalizeCategory(this.mapDoc(doc.id, doc.data()) as Category),
      }));
      const categoriesByName = new Map<
        string,
        Array<{ ref: FirebaseFirestore.DocumentReference; value: Category }>
      >();

      categoryDocs.forEach((category) => {
        const key = normalizeName(category.value.name);
        const group = categoriesByName.get(key) ?? [];
        group.push(category);
        categoriesByName.set(key, group);
      });

      const missingDefaults = defaultCategories.filter(
        (category) => !categoriesByName.has(normalizeName(category.name)),
      );
      const duplicateGroups = Array.from(categoriesByName.values()).filter(
        (group) => group.length > 1,
      );

      if (!missingDefaults.length && !duplicateGroups.length) {
        return;
      }

      const batch = this.db.batch();

      missingDefaults.forEach((category) => {
        const created = {
          ...category,
          id: randomUUID(),
          createdAt: new Date().toISOString(),
        };
        batch.set(this.categoriesRef(userId).doc(created.id), created);
      });

      duplicateGroups.forEach((group) => {
        const [, ...duplicates] = [...group].sort((left, right) =>
          left.value.createdAt.localeCompare(right.value.createdAt),
        );

        duplicates.forEach((duplicate) => {
          batch.delete(duplicate.ref);
        });
      });

      await this.withTimeout(
        'repair default categories in Firestore',
        batch.commit(),
      );
    })().finally(() => {
      this.categorySeedTasks.delete(userId);
    });

    this.categorySeedTasks.set(userId, task);
    await task;
  }

  private async ensureDefaultPaymentMethods(userId: string) {
    const existingTask = this.paymentMethodSeedTasks.get(userId);

    if (existingTask) {
      await existingTask;
      return;
    }

    const task = (async () => {
      await this.ensureUserDoc(userId);
      const snapshot = await this.withTimeout(
        'read payment methods from Firestore',
        this.paymentMethodsRef(userId).get(),
      );
      const paymentMethodDocs = snapshot.docs.map((doc) => ({
        ref: doc.ref,
        value: this.mapDoc(doc.id, doc.data()) as PaymentMethod,
      }));

      if (paymentMethodDocs.length) {
        return;
      }

      const cashPaymentMethod = {
        ...defaultPaymentMethods[0],
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      };

      await this.withTimeout(
        'seed the initial payment method in Firestore',
        this.paymentMethodsRef(userId).doc(cashPaymentMethod.id).set(cashPaymentMethod),
      );
    })().finally(() => {
      this.paymentMethodSeedTasks.delete(userId);
    });

    this.paymentMethodSeedTasks.set(userId, task);
    await task;
  }

  private async ensureDefaultSettings(userId: string) {
    await this.ensureUserDoc(userId);
    const ref = this.settingsRef(userId);
    const snapshot = await this.withTimeout(
      'read user settings from Firestore',
      ref.get(),
    );

    if (snapshot.exists) {
      return;
    }

    await this.withTimeout(
      'seed default settings in Firestore',
      ref.set(normalizeSettings()),
    );
  }

  async listExpenses(userId: string, filters?: ExpenseFilters) {
    await this.ensureUserDoc(userId);
    await this.ensureDefaultPaymentMethods(userId);
    const paymentMethods = await this.listPaymentMethods(userId);
    const snapshot = await this.withTimeout(
      'fetch expenses from Firestore',
      this.expensesRef(userId).get(),
    );
    return snapshot.docs
      .map((doc) =>
        normalizeLegacyExpense(
          this.mapDoc(doc.id, doc.data()) as Expense,
          paymentMethods,
        ),
      )
      .filter((expense) => matchesFilters(expense, filters))
      .sort((left, right) => right.date.localeCompare(left.date));
  }

  async createExpense(userId: string, input: ExpenseInput, idempotencyKey?: string) {
    await this.ensureUserDoc(userId);
    const expense: Expense = {
      id: idempotencyKey ? createHash('sha256').update(`${userId}:${idempotencyKey}`).digest('hex') : randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };

    const ref = this.expensesRef(userId).doc(expense.id);
    if (!idempotencyKey) {
      await this.withTimeout('create an expense in Firestore', ref.set(expense));
      return expense;
    }
    const requestRef = this.usersRef().doc(userId).collection('expenseRequests').doc(expense.id);
    return this.withTimeout('create an expense in Firestore', this.db.runTransaction(async (transaction) => {
      const [request, existing] = await Promise.all([transaction.get(requestRef), transaction.get(ref)]);
      if (request.exists && !existing.exists) throw new AppError(409, 'This expense request was already completed and its expense was removed.');
      if (existing.exists) {
        const saved = { ...existing.data(), id: existing.id } as Expense;
        assertSameExpenseInput(saved, input);
        if (!request.exists) transaction.create(requestRef, { expenseId: expense.id, createdAt: expense.createdAt });
        return saved;
      }
      transaction.create(ref, expense);
      transaction.create(requestRef, { expenseId: expense.id, createdAt: expense.createdAt });
      return expense;
    }));
  }

  async updateExpense(userId: string, expenseId: string, input: ExpenseInput, expected?: Expense) {
    const ref = this.expensesRef(userId).doc(expenseId);
    if (expected) return this.withTimeout('update an expense in Firestore', this.db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new AppError(409, 'This expense has already changed.');
      const current = { ...snapshot.data(), id: snapshot.id } as Expense;
      assertSameExpenseInput(current, expected);
      const updated = { ...current, ...input };
      transaction.set(ref, updated);
      return updated;
    }));
    const existing = await this.withTimeout('load an expense from Firestore', ref.get());

    if (!existing.exists) {
      throw new Error('Expense not found');
    }

    const updated = {
      ...(existing.data() as Expense),
      ...input,
      id: expenseId,
    };

    await this.withTimeout('update an expense in Firestore', ref.set(updated));
    return updated;
  }

  async deleteExpense(userId: string, expenseId: string, expected?: Expense) {
    if (expected) {
      const ref = this.expensesRef(userId).doc(expenseId);
      await this.withTimeout('delete an expense from Firestore', this.db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) throw new AppError(409, 'This expense has already changed.');
        assertSameExpenseInput({ ...snapshot.data(), id: snapshot.id } as Expense, expected);
        transaction.delete(ref);
      }));
      return;
    }
    await this.withTimeout(
      'delete an expense from Firestore',
      this.expensesRef(userId).doc(expenseId).delete(),
    );
  }

  async listCategories(userId: string) {
    await this.ensureDefaultCategories(userId);
    const snapshot = await this.withTimeout(
      'fetch categories from Firestore',
      this.categoriesRef(userId).get(),
    );
    return snapshot.docs
      .map((doc) => normalizeCategory(this.mapDoc(doc.id, doc.data()) as Category))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createCategory(userId: string, input: CategoryInput) {
    await this.ensureUserDoc(userId);
    const category: Category = {
      id: randomUUID(),
      ...input,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    const normalized = normalizeCategory(category);

    await this.withTimeout(
      'create a category in Firestore',
      this.categoriesRef(userId).doc(normalized.id).set(normalized),
    );
    return normalized;
  }

  async updateCategory(userId: string, categoryId: string, input: CategoryInput) {
    const ref = this.categoriesRef(userId).doc(categoryId);
    const existing = await this.withTimeout('load a category from Firestore', ref.get());

    if (!existing.exists) {
      throw new Error('Category not found');
    }

    const updated = normalizeCategory({
      ...(existing.data() as Category),
      ...input,
      id: categoryId,
    });

    await this.withTimeout('update a category in Firestore', ref.set(updated));
    return updated;
  }

  async deleteCategory(userId: string, categoryId: string) {
    const ref = this.categoriesRef(userId).doc(categoryId);
    const existing = await this.withTimeout('load a category from Firestore', ref.get());

    if (!existing.exists) {
      throw new AppError(404, 'Category not found');
    }

    const current = existing.data() as Partial<Category> | undefined;

    if (!current?.name) {
      throw new AppError(404, 'Category not found');
    }

    const expenseSnapshot = await this.withTimeout(
      'check whether a category is linked to expenses in Firestore',
      this.expensesRef(userId).where('category', '==', current.name).limit(1).get(),
    );

    if (!expenseSnapshot.empty) {
      throw new AppError(
        400,
        'This category is used by one or more transactions and cannot be deleted yet.',
      );
    }

    await this.withTimeout(
      'delete a category from Firestore',
      ref.delete(),
    );
  }

  async listBudgets(userId: string, month?: string) {
    await this.ensureUserDoc(userId);
    const snapshot = await this.withTimeout(
      'fetch budgets from Firestore',
      this.budgetsRef(userId).get(),
    );
    return resolveBudgetsForMonth(
      snapshot.docs.map((doc) => this.mapDoc(doc.id, doc.data()) as Budget),
      month,
    );
  }

  async upsertBudget(userId: string, input: BudgetInput) {
    await this.ensureUserDoc(userId);
    const snapshot = await this.withTimeout(
      'look up an existing budget in Firestore',
      this.budgetsRef(userId)
        .where('category', '==', input.category)
        .where('month', '==', input.month)
        .limit(1)
        .get(),
    );

    if (!snapshot.empty) {
      const doc = snapshot.docs[0];
      const updated = {
        ...(doc.data() as Budget),
        limit: input.limit,
      };
      await this.withTimeout('update a budget in Firestore', doc.ref.set(updated));
      return this.mapDoc(doc.id, updated) as Budget;
    }

    const budget: Budget = {
      id: randomUUID(),
      ...input,
      createdAt: new Date().toISOString(),
    };

    await this.withTimeout(
      'create a budget in Firestore',
      this.budgetsRef(userId).doc(budget.id).set(budget),
    );
    return budget;
  }

  async listPaymentMethods(userId: string) {
    await this.ensureDefaultPaymentMethods(userId);
    const snapshot = await this.withTimeout(
      'fetch payment methods from Firestore',
      this.paymentMethodsRef(userId).get(),
    );
    return snapshot.docs
      .map((doc) =>
        normalizePaymentMethod(this.mapDoc(doc.id, doc.data()) as PaymentMethod),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createPaymentMethod(userId: string, input: PaymentMethodInput) {
    await this.ensureUserDoc(userId);
    const paymentMethod: PaymentMethod = {
      id: randomUUID(),
      ...input,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    const normalized = normalizePaymentMethod(paymentMethod);

    await this.withTimeout(
      'create a payment method in Firestore',
      this.paymentMethodsRef(userId).doc(normalized.id).set(normalized),
    );
    return normalized;
  }

  async updatePaymentMethod(
    userId: string,
    paymentMethodId: string,
    input: PaymentMethodInput,
  ) {
    const ref = this.paymentMethodsRef(userId).doc(paymentMethodId);
    const existing = await this.withTimeout(
      'load a payment method from Firestore',
      ref.get(),
    );

    if (!existing.exists) {
      throw new Error('Payment method not found');
    }

    const updated = normalizePaymentMethod({
      ...(existing.data() as PaymentMethod),
      ...input,
      id: paymentMethodId,
    });

    await this.withTimeout('update a payment method in Firestore', ref.set(updated));

    const expenseSnapshot = await this.withTimeout(
      'load expenses linked to a payment method in Firestore',
      this.expensesRef(userId).where('paymentMethodId', '==', paymentMethodId).get(),
    );

    if (!expenseSnapshot.empty) {
      const batch = this.db.batch();
      expenseSnapshot.docs.forEach((doc) => {
        batch.set(
          doc.ref,
          {
            ...(doc.data() as Expense),
            paymentMethodName: updated.name,
            source: updated.type,
          },
        );
      });
      await this.withTimeout(
        'refresh expense payment method labels in Firestore',
        batch.commit(),
      );
    }

    return updated;
  }

  async deletePaymentMethod(userId: string, paymentMethodId: string) {
    const expenseSnapshot = await this.withTimeout(
      'check whether a payment method is linked to expenses in Firestore',
      this.expensesRef(userId).where('paymentMethodId', '==', paymentMethodId).limit(1).get(),
    );

    if (!expenseSnapshot.empty) {
      throw new AppError(
        400,
        'This payment method is used by one or more transactions and cannot be deleted yet.',
      );
    }

    await this.withTimeout(
      'delete a payment method from Firestore',
      this.paymentMethodsRef(userId).doc(paymentMethodId).delete(),
    );
  }

  async getSettings(userId: string) {
    await this.ensureDefaultSettings(userId);
    const snapshot = await this.withTimeout(
      'fetch user settings from Firestore',
      this.settingsRef(userId).get(),
    );

    return normalizeSettings(snapshot.data() as Partial<UserSettings> | undefined);
  }

  async updateSettings(userId: string, input: UserSettingsInput) {
    await this.ensureUserDoc(userId);
    const updated = normalizeSettings({
      ...input,
      updatedAt: new Date().toISOString(),
    });

    await this.withTimeout(
      'update user settings in Firestore',
      this.settingsRef(userId).set(updated, { merge: true }),
    );

    return updated;
  }
}

export function createDataStore(provider: 'memory' | 'firestore') {
  if (provider === 'firestore') {
    return new FirestoreStore(getFirestoreClient());
  }

  return new MemoryStore();
}

export function getCurrentMonthRange() {
  return {
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
  };
}
