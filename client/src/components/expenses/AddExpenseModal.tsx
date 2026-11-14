import { useEffect, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { Button } from '@/components/ui/Button';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { getCurrencySymbol } from '@/lib/format';
import {
  getPaymentMethodTypeLabel,
  paymentMethodIcons,
} from '@/lib/payment-methods';
import { cn } from '@/lib/utils';
import { useAppData } from '@/store/AppDataContext';
import type { PaymentMethod } from '@/types/domain';

const expenseSchema = z.object({
  amount: z.coerce.number().positive('Amount is required'),
  category: z.string().min(1, 'Category is required'),
  paymentMethodId: z.string().min(1, 'Payment method is required'),
  paymentMethodName: z.string().min(1, 'Payment method is required'),
  source: z.enum(['credit_card', 'debit_card', 'upi', 'cash']),
  date: z.string().min(1, 'Date is required'),
  note: z.string().max(120).optional(),
  merchant: z.string().max(80).optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

function buildDefaultExpenseValues(
  categories: Array<{ name: string }>,
  paymentMethods: PaymentMethod[],
): Partial<ExpenseFormValues> {
  const defaultPaymentMethod =
    paymentMethods.find((paymentMethod) => paymentMethod.isDefault) ??
    paymentMethods[0];

  return {
    amount: undefined,
    category: categories[0]?.name ?? '',
    paymentMethodId: defaultPaymentMethod?.id ?? '',
    paymentMethodName: defaultPaymentMethod?.name ?? '',
    source: defaultPaymentMethod?.type ?? 'cash',
    date: format(new Date(), 'yyyy-MM-dd'),
    note: '',
    merchant: '',
  };
}

export function AddExpenseModal() {
  const navigate = useNavigate();
  const {
    categories,
    paymentMethods,
    settings,
    editingExpense,
    isExpenseModalOpen,
    canPerformServerActions,
    closeExpenseModal,
    saveExpense,
    wakeServer,
    isWakingServer,
  } = useAppData();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const selectedCardId = searchParams.get('method') ?? searchParams.get('card');
  const initialPaymentMethods = useMemo(() => {
    if (location.pathname !== '/payments' && location.pathname !== '/cards') return paymentMethods;
    const selected = paymentMethods.find((method) => method.id === selectedCardId);
    return selected ? [selected] : paymentMethods;
  }, [location.pathname, selectedCardId, paymentMethods]);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      amount: undefined,
      category: '',
      paymentMethodId: '',
      paymentMethodName: '',
      source: 'cash',
      date: format(new Date(), 'yyyy-MM-dd'),
      note: '',
      merchant: '',
    },
  });
  const amountField = register('amount');

  useEffect(() => {
    if (!isExpenseModalOpen) {
      return;
    }

    if (editingExpense) {
      reset({
        amount: editingExpense.amount,
        category: editingExpense.category,
        paymentMethodId: editingExpense.paymentMethodId,
        paymentMethodName: editingExpense.paymentMethodName,
        source: editingExpense.source,
        date: editingExpense.date,
        note: editingExpense.note || '',
        merchant: editingExpense.merchant || '',
      });
      return;
    }

    reset(buildDefaultExpenseValues(categories, initialPaymentMethods));
  }, [categories, editingExpense, isExpenseModalOpen, initialPaymentMethods, reset]);

  useEffect(() => {
    if (!isExpenseModalOpen || editingExpense || typeof window === 'undefined') {
      return;
    }

    if (window.innerWidth >= 1024) {
      return;
    }

    const focusTimer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 180);

    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [editingExpense, isExpenseModalOpen]);

  useEffect(() => {
    if (!isExpenseModalOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleDialogKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeExpenseModal();
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not([type="hidden"]), select, textarea, a[href]',
      ) ?? []).filter((element) => element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
    document.addEventListener('keydown', handleDialogKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleDialogKey);
      previousFocus?.focus();
    };
  }, [isExpenseModalOpen, closeExpenseModal]);

  if (!isExpenseModalOpen) {
    return null;
  }

  const selectedCategory = watch('category');
  const selectedCategoryRecord = categories.find(
    (category) => category.name === selectedCategory,
  );
  const selectedPaymentMethodId = watch('paymentMethodId');
  const submitExpense = handleSubmit(async (values) => {
    await saveExpense(values, editingExpense?.id);

    if (!editingExpense) {
      reset(buildDefaultExpenseValues(categories, initialPaymentMethods));
    }
  });

  function openCategoryManager() {
    closeExpenseModal();
    navigate('/budgets?view=categories');
  }

  function openPaymentManager() {
    closeExpenseModal();
    navigate('/payments');
  }

  function selectPaymentMethod(paymentMethod: PaymentMethod) {
    setValue('paymentMethodId', paymentMethod.id, { shouldValidate: true });
    setValue('paymentMethodName', paymentMethod.name, { shouldValidate: true });
    setValue('source', paymentMethod.type, { shouldValidate: true });
  }

  return (
    <div className="fixed inset-0 z-50 bg-background/90">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="expense-title" className="expense-sheet mx-auto flex max-w-2xl flex-col bg-background">
        <header className="flex shrink-0 items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-4 py-2 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={closeExpenseModal}
              aria-label="Close expense form"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-low"
            >
              <MaterialIcon name="close" />
            </button>
            <h2 id="expense-title" className="text-lg font-semibold tracking-tight text-on-surface">
              {editingExpense ? 'Edit Transaction' : 'Add Transaction'}
            </h2>
          </div>

          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary">
            <MaterialIcon name="account_balance_wallet" filled className="text-[20px]" />
          </div>
        </header>

        <form
          onSubmit={submitExpense}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-6"
        >
          {!canPerformServerActions ? (
            <div className="mb-6 rounded-[1.5rem] border border-outline-variant/20 bg-surface-container-low p-4">
              <p className="text-sm font-semibold text-on-surface">
                Wake the server before saving a transaction.
              </p>
              <p className="mt-1 text-sm text-on-surface-variant">
                This form stays open, but the save action is disabled until the backend responds.
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-4 gap-2"
                onClick={() => void wakeServer()}
                disabled={isWakingServer}
              >
                <MaterialIcon
                  name={isWakingServer ? 'autorenew' : 'power'}
                  className={isWakingServer ? 'animate-spin' : 'text-[18px]'}
                />
                {isWakingServer ? 'Waking server...' : 'Wake server'}
              </Button>
            </div>
          ) : null}

          <input type="hidden" {...register('paymentMethodId')} />
          <input type="hidden" {...register('paymentMethodName')} />
          <input type="hidden" {...register('source')} />

          <section className="mb-5 text-center sm:mb-6">
            <label htmlFor="expense-amount" className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
              Amount
            </label>
            <div className="flex items-center justify-center gap-2">
              <span className="text-3xl font-light text-on-surface sm:text-4xl">
                {getCurrencySymbol(settings.currency)}
              </span>
              <input
                id="expense-amount"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'amount-error' : undefined}
                autoFocus={!editingExpense}
                type="number"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                className="w-full border-none bg-transparent text-center text-5xl font-semibold tracking-[-0.04em] text-primary outline-none placeholder:text-surface-dim sm:text-6xl"
                {...amountField}
                ref={(element) => {
                  amountField.ref(element);
                  amountInputRef.current = element;
                }}
              />
            </div>
            {errors.amount ? (
              <p id="amount-error" role="alert" className="mt-2 text-sm text-error">{errors.amount.message}</p>
            ) : null}
          </section>

          <section className="mb-5">
            <div className="mb-4 flex items-end justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                CATEGORY
              </h3>
              <button
                type="button"
                onClick={openCategoryManager}
                className="min-h-11 rounded-lg bg-primary-container px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary transition hover:bg-surface-container-high"
              >
                Manage
              </button>
            </div>

            {!categories.length ? (
              <div className="rounded-[1.75rem] bg-surface-container-low p-5">
                <p className="text-sm leading-6 text-on-surface">
                  You do not have any categories yet. Create one first and then
                  come back to finish this transaction.
                </p>
                <Button
                  type="button"
                  className="mt-4 gap-2"
                  onClick={openCategoryManager}
                >
                  <MaterialIcon name="add" filled className="text-[18px]" />
                  Create Category
                </Button>
              </div>
            ) : (
              <ChoiceChips label="Choose category" value={selectedCategory} onChange={(value) => setValue('category', value, { shouldValidate: true })} wrap
                options={categories.map((category) => ({ value: category.name, label: category.name, icon: category.icon }))} />
            )}
            {errors.category ? (
              <p className="mt-3 text-sm text-error">{errors.category.message}</p>
            ) : null}
          </section>

          <section className="grid gap-4">
            <div className="rounded-xl bg-surface-container-low p-3 sm:p-4">
              <div className="flex items-end justify-between gap-4">
                <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                  Payment Method
                </span>
                <button
                  type="button"
                  onClick={openPaymentManager}
                  className="min-h-11 rounded-lg bg-primary-container px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary transition hover:bg-surface-container-high"
                >
                  Manage
                </button>
              </div>

              {!paymentMethods.length ? (
                <div className="mt-3 rounded-[1.25rem] bg-surface-container-lowest p-4">
                  <p className="text-sm leading-6 text-on-surface">
                    Add at least one card name, UPI handle, or cash wallet in
                    Payments before saving transactions.
                  </p>
                  <Button
                    type="button"
                    className="mt-4 gap-2"
                    onClick={openPaymentManager}
                  >
                    <MaterialIcon name="person" className="text-[18px]" />
                    Open Payments
                  </Button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {paymentMethods.map((paymentMethod) => {
                    const isSelected = selectedPaymentMethodId === paymentMethod.id;

                    return (
                      <button
                        key={paymentMethod.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectPaymentMethod(paymentMethod)}
                        className={`flex w-full items-center justify-between min-h-14 min-w-0 gap-2 rounded-lg px-3 py-3 text-left transition sm:rounded-[1.25rem] sm:py-4 ${
                          isSelected
                            ? 'bg-primary text-on-primary shadow-ambient'
                            : 'bg-surface-container-lowest text-on-surface'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex h-10 w-10 items-center justify-center rounded-[1rem] bg-surface-container-lowest/70 text-primary sm:h-11 sm:w-11 sm:rounded-2xl">
                            <MaterialIcon
                              name={
                                paymentMethodIcons[paymentMethod.type] || 'account_balance_wallet'
                              }
                              className="text-[18px] sm:text-[20px]"
                            />
                          </span>
                          <span>
                            <span className="block break-words text-sm font-semibold">
                              {paymentMethod.name}
                            </span>
                            <span
                              className={`block text-xs ${
                                isSelected ? 'text-white/80' : 'text-on-surface-variant'
                              }`}
                            >
                              {getPaymentMethodTypeLabel(paymentMethod.type)}
                            </span>
                          </span>
                        </span>
                        {isSelected ? (
                          <MaterialIcon name="check_circle" filled className="text-[20px]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
              {errors.paymentMethodId ? (
                <p className="mt-3 text-sm text-error">
                  {errors.paymentMethodId.message}
                </p>
              ) : null}
            </div>

            <label className="rounded-xl bg-surface-container-low p-3 sm:p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Transaction Date
              </span>
              <input
                type="date"
                className="mt-3 w-full rounded-[1rem] border-none bg-surface-container-lowest px-4 py-3.5 text-base font-medium text-on-surface outline-none sm:rounded-[1.25rem] sm:py-4 sm:text-sm"
                {...register('date')}
              />
            </label>

            <label className="rounded-xl bg-surface-container-low p-3 sm:p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Merchant
              </span>
              <input
                type="text"
                placeholder="Where did you spend?"
                className="mt-3 w-full rounded-[1rem] border-none bg-surface-container-lowest px-4 py-3.5 text-base font-medium text-on-surface outline-none placeholder:text-on-surface-variant sm:rounded-[1.25rem] sm:py-4 sm:text-sm"
                {...register('merchant')}
              />
            </label>

            <label className="rounded-xl bg-surface-container-low p-3 sm:p-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Note (Optional)
              </span>
              <textarea
                rows={2}
                placeholder="What was this for?"
                className="mt-3 w-full resize-none rounded-[1.25rem] border-none bg-surface-container-lowest px-4 py-4 text-base font-medium text-on-surface outline-none placeholder:text-on-surface-variant sm:text-sm"
                {...register('note')}
              />
            </label>
          </section>

          <p className="mt-5 text-xs leading-5 text-on-surface-variant">
            {selectedCategoryRecord?.includeInMonthlyBudget === false
              ? 'This category is excluded from your monthly budget.'
              : 'This expense counts toward your monthly budget.'}
          </p>
        </form>

        <div className="shrink-0 border-t border-outline-variant bg-surface-container-lowest px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 sm:px-6 sm:pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          <div className="mx-auto max-w-2xl">
            <Button
              type="button"
              disabled={isSubmitting || !canPerformServerActions}
              className="w-full gap-2 py-3.5 text-base"
              onClick={() => void submitExpense()}
            >
              <MaterialIcon name="check_circle" filled />
              {isSubmitting ? 'Saving...' : 'Save Transaction'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
