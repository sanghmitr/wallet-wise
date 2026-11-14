import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import {
  formatChatTime,
  formatCurrency,
  formatExpenseDate,
} from '@/lib/format';
import { useAppData } from '@/store/AppDataContext';
import type { ChatMessage, ChatResponsePayload, Expense } from '@/types/domain';

const suggestions = [
  'How much did I spend this month?',
  'Which budgets are close to the limit?',
  'Show my spending by category',
];

const composerActions = [
  {
    label: 'Monthly summary',
    hint: 'Draft a spending summary question.',
    icon: 'query_stats',
    prompt: 'How much did I spend this month?',
  },
  {
    label: 'Budget check',
    hint: 'Ask which budgets are near the limit.',
    icon: 'savings',
    prompt: 'Which budgets are close to the limit?',
  },
] as const;

function buildExpenseTitle(expense: Expense) {
  return expense.note || expense.merchant || expense.category;
}

function MessageAvatar({ role }: { role: ChatMessage['role'] }) {
  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
        role === 'assistant'
          ? 'bg-primary text-on-primary'
          : 'bg-surface-container-high text-on-surface'
      }`}
    >
      <MaterialIcon
        name={role === 'assistant' ? 'forum' : 'person'}
        filled={role === 'assistant'}
        className="text-[20px]"
      />
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex items-end gap-3">
      <MessageAvatar role="assistant" />
      <div className="rounded-[1.75rem] rounded-bl-md bg-surface-container-low px-5 py-4 shadow-ambient">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary/70 [animation-delay:0ms]" />
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary/55 [animation-delay:160ms]" />
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary/40 [animation-delay:320ms]" />
        </div>
      </div>
    </div>
  );
}

function AssistantResultCards({ payload }: { payload: ChatResponsePayload }) {
  const { settings } = useAppData();
  const matches = payload.matches ?? [];
  const total = matches.reduce((sum, expense) => sum + expense.amount, 0);
  const topCategory =
    Object.entries(
      matches.reduce<Record<string, number>>((accumulator, expense) => {
        accumulator[expense.category] =
          (accumulator[expense.category] || 0) + expense.amount;
        return accumulator;
      }, {}),
    ).sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;

  return (
    <div className="mt-3 space-y-3">
      {payload.expense ? (
        <div className="rounded-[1.5rem] border border-primary/12 bg-surface-container-lowest p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-primary">
                Expense Saved
              </p>
              <h4 className="mt-2 text-base font-semibold text-on-surface">
                {buildExpenseTitle(payload.expense)}
              </h4>
              <p className="mt-1 text-sm text-on-surface-variant">
                {payload.expense.category} • {payload.expense.paymentMethodName} •{' '}
                {formatExpenseDate(payload.expense.date)}
              </p>
            </div>
            <p className="text-sm font-semibold text-on-surface">
              {formatCurrency(payload.expense.amount, settings.currency)}
            </p>
          </div>
        </div>
      ) : null}

      {matches.length ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[1.5rem] bg-surface-container-lowest p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                Matches
              </p>
              <p className="mt-2 text-lg font-semibold text-on-surface">
                {matches.length}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-surface-container-lowest p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                Total
              </p>
              <p className="mt-2 text-lg font-semibold text-on-surface">
                {formatCurrency(total, settings.currency)}
              </p>
            </div>
            <div className="rounded-[1.5rem] bg-surface-container-lowest p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                Top Category
              </p>
              <p className="mt-2 text-lg font-semibold text-on-surface">
                {topCategory ?? 'N/A'}
              </p>
            </div>
          </div>

          {!payload.expense ? (
            <div className="space-y-2">
              {matches.slice(0, 4).map((expense) => (
                <div
                  key={expense.id}
                  className="flex items-start justify-between gap-3 rounded-[1.25rem] bg-surface-container-lowest p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      {buildExpenseTitle(expense)}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      {expense.category} • {expense.paymentMethodName} •{' '}
                      {formatExpenseDate(expense.date)}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-on-surface">
                    {formatCurrency(expense.amount, settings.currency)}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      {payload.budgetAlerts?.length ? (
        <div className="rounded-[1.5rem] border border-error/15 bg-error/5 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-error">
            Budget Alerts
          </p>
          <div className="mt-3 space-y-2">
            {payload.budgetAlerts.map((alert) => (
              <div
                key={alert.category}
                className="flex items-center justify-between gap-3 rounded-[1.25rem] bg-surface-container-lowest/80 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    {alert.category}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {formatCurrency(alert.spent, settings.currency)} of{' '}
                    {formatCurrency(alert.limit, settings.currency)}
                  </p>
                </div>
                <p className="text-sm font-semibold text-error">
                  {Math.round(alert.usage * 100)}%
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function EmptyConversation({
  onPrompt,
}: {
  onPrompt: (prompt: string) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-start px-0 py-4 text-left">
      <div className="flex h-14 w-14 items-center justify-center rounded-[1.5rem] bg-primary text-on-primary shadow-ambient">
        <MaterialIcon name="forum" filled className="text-[26px]" />
      </div>
      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
        AI Assistant
      </p>
      <h1 className="mt-3 max-w-2xl text-[1.5rem] font-semibold tracking-tight text-on-surface sm:text-3xl">
        Your spending, explained.
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-on-surface-variant">
        Try a quick summary, a budget check, or a message like "I spent 450 on
        Zomato".
      </p>

      <div className="mt-5 grid w-full gap-2 sm:grid-cols-2">
        {suggestions.map((item) => (
          <button
            key={item}
            onClick={() => onPrompt(item)}
            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-3 text-left text-sm font-medium text-on-surface transition hover:bg-surface-container-low"
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChatPanel() {
  const {
    chatMessages,
    submitChatMessage,
    canPerformServerActions,
    wakeServer,
    isWakingServer,
  } = useAppData();
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isComposerActionsOpen, setIsComposerActionsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const hasConversation = useMemo(
    () => chatMessages.some((message) => message.role === 'user'),
    [chatMessages],
  );
  const conversationMessages = useMemo(() => {
    if (!hasConversation) {
      return [] as ChatMessage[];
    }

    return chatMessages.filter(
      (message, index) => !(index === 0 && message.role === 'assistant'),
    );
  }, [chatMessages, hasConversation]);

  useEffect(() => {
    containerRef.current?.scrollTo({
      top: containerRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [conversationMessages, isSending]);

  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) {
      return;
    }

    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
  }, [draft]);

  useEffect(() => {
    if (!isComposerActionsOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target;

      if (!(target instanceof Node) || composerRef.current?.contains(target)) {
        return;
      }

      setIsComposerActionsOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsComposerActionsOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isComposerActionsOpen]);

  function focusComposerAtEnd() {
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;

      if (!textarea) {
        return;
      }

      textarea.focus();
      const cursor = textarea.value.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  function applyComposerAction(prompt: string) {
    setDraft(prompt);
    setIsComposerActionsOpen(false);
    focusComposerAtEnd();
  }

  async function handleSend(message: string) {
    const trimmed = message.trim();

    if (!trimmed || isSending) {
      return;
    }

    setIsSending(true);
    setDraft('');
    setIsComposerActionsOpen(false);

    try {
      await submitChatMessage(trimmed);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="relative mx-auto flex min-h-[calc(100vh-8rem)] w-full max-w-5xl flex-col">
      <div
        ref={containerRef}
        className="no-scrollbar flex-1 overflow-y-auto pb-48"
      >
        {!hasConversation ? (
          <EmptyConversation onPrompt={applyComposerAction} />
        ) : (
          <div className="space-y-6 pt-2">
            {conversationMessages.map((message) => (
              <div
                key={message.id}
                className={`flex gap-3 ${
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {message.role === 'assistant' ? <MessageAvatar role="assistant" /> : null}

                <div
                  className={`max-w-[min(52rem,86vw)] ${
                    message.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <Card
                    className={`${
                      message.role === 'user'
                        ? 'rounded-tr-md bg-primary text-on-primary'
                        : 'rounded-tl-md bg-surface-container-low'
                    } ${
                      message.status === 'error'
                        ? 'border border-error/20 bg-error/5 text-on-surface'
                        : ''
                    }`}
                  >
                    <p className="whitespace-pre-wrap text-[15px] leading-7 sm:text-base">
                      {message.content}
                    </p>
                  </Card>

                  {message.role === 'assistant' && message.payload ? (
                    <AssistantResultCards payload={message.payload} />
                  ) : null}

                  <span className="mt-2 block px-1 text-[10px] font-medium uppercase tracking-[0.24em] text-on-surface-variant">
                    {message.role === 'user' ? 'You' : 'Assistant'} •{' '}
                    {formatChatTime(message.timestamp)}
                  </span>
                </div>

                {message.role === 'user' ? <MessageAvatar role="user" /> : null}
              </div>
            ))}

            {isSending ? <TypingBubble /> : null}
          </div>
        )}
      </div>

      <div className="chat-composer fixed left-0 right-0 z-20 border-t border-outline-variant bg-background px-3 py-2 lg:bottom-6 lg:left-60 lg:px-8">
        <div className="mx-auto max-w-5xl">
          {!canPerformServerActions ? (
            <div className="mb-3 rounded-[1.5rem] border border-outline-variant/20 bg-surface-container-lowest/88 px-4 py-3 shadow-ambient">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-on-surface-variant">
                  Wake the server before sending chat actions or AI expense commands.
                </p>
                <Button
                  variant="secondary"
                  className="shrink-0 gap-2"
                  onClick={() => void wakeServer()}
                  disabled={isWakingServer}
                >
                  <MaterialIcon
                    name={isWakingServer ? 'autorenew' : 'power'}
                    className={isWakingServer ? 'animate-spin' : 'text-[18px]'}
                  />
                  {isWakingServer ? 'Waking' : 'Wake server'}
                </Button>
              </div>
            </div>
          ) : null}

          <div
            ref={composerRef}
            className="rounded-xl border border-outline bg-surface-container-lowest p-2"
          >
            {isComposerActionsOpen ? (
              <div
                id="chat-composer-quick-actions"
                className="mb-3 rounded-[1.6rem] border border-outline-variant/20 bg-surface-container-low px-3 py-3 shadow-ambient"
              >
                <div className="mb-3 flex items-center justify-between gap-3 px-1">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary">
                      Quick Actions
                    </p>
                    <p className="mt-1 text-sm text-on-surface-variant">
                      Tap a shortcut to draft a chat command.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsComposerActionsOpen(false)}
                    className="rounded-full p-2 text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                    aria-label="Close quick actions"
                  >
                    <MaterialIcon name="close" className="text-[18px]" />
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {composerActions.map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() => applyComposerAction(action.prompt)}
                      className="rounded-[1.3rem] border border-outline-variant/20 bg-surface-container-lowest px-4 py-3 text-left transition hover:-translate-y-0.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-primary">
                          <MaterialIcon name={action.icon} className="text-[20px]" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-on-surface">
                            {action.label}
                          </p>
                          <p className="mt-1 text-sm leading-6 text-on-surface-variant">
                            {action.hint}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-end gap-3">
              <button
                type="button"
                onClick={() => setIsComposerActionsOpen((current) => !current)}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition ${
                  isComposerActionsOpen
                    ? 'border-primary/20 bg-primary text-on-primary'
                    : 'border-transparent bg-primary-container text-primary hover:border-outline-variant/20 hover:bg-surface-container-low'
                }`}
                aria-haspopup="dialog"
                aria-label="Open quick chat actions"
                aria-expanded={isComposerActionsOpen}
                aria-controls="chat-composer-quick-actions"
              >
                <MaterialIcon
                  name={isComposerActionsOpen ? 'close' : 'edit_note'}
                  className="text-[22px]"
                />
              </button>

              <textarea
                ref={textareaRef}
                value={draft}
                rows={1}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && canPerformServerActions) {
                    event.preventDefault();
                    void handleSend(draft);
                  }
                }}
                disabled={!canPerformServerActions}
                className="max-h-[180px] min-h-[44px] min-w-0 flex-1 resize-none border-none bg-transparent py-3 text-base leading-7 text-on-surface outline-none placeholder:text-on-surface-variant/60"
                aria-label="Message Wallet Wise"
                placeholder="Ask about your spending…"
              />

              <Button
                className="h-12 w-12 shrink-0 rounded-full p-0"
                onClick={() => void handleSend(draft)}
                disabled={isSending || !draft.trim() || !canPerformServerActions}
                aria-label="Send message"
              >
                <MaterialIcon name="arrow_upward" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
