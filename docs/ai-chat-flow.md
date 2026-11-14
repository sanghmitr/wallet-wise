# AI chat server

The chat endpoint interprets requests, validates them against the user's saved categories and payment methods, and computes answers from the complete matching ledger. Voice input and frontend result rendering are outside this implementation.

## Request contract

`POST /api/chat` still accepts `{ "message": "How much did I spend this month?" }`. Authentication middleware supplies the user identity; conversation IDs never grant access to another user's data.

Optional fields:

| Field | Behavior |
| --- | --- |
| `conversationId` | Isolated thread ID (1–80 letters, digits, underscores or hyphens). Existing clients use the user's `default` thread. |
| `requestId` | Unique message/retry ID (8–128 letters, digits, underscores or hyphens). Reuse for a transport retry; use a new ID for a new message. Reusing an ID with different request content returns HTTP 409. |
| `timeZone` | Valid IANA time zone, such as `Asia/Kolkata`. Otherwise `CHAT_TIME_ZONE` is used (default `Asia/Kolkata`). |
| `resetConversation` | Clear the selected thread's context before processing this message. |
| `responseVersion` | Set to `2` for paginated `matches`. Without this field, full legacy matches are preserved so the existing frontend's totals remain correct. |
| `page` | Transaction page, starting at 1. “Show more” also advances the current query's page. |

Messages are trimmed, required, and capped at 4,000 characters.

## Response contract

Existing `response`, `intent`, `matches`, `budgetAlerts`, and single-add `expense` fields remain compatible. Text responses include resolved calendar dates and relevant filters.

Additional fields:

- `result.type`: summary, search, breakdown, trend, compare, budget, clarification, or receipt.
- `result.summary`: count, total, top category, computed over all matches, independently of pagination.
- `result.scope` and `result.filters`: resolved dates, labels, category, merchant, amount bounds and payment method.
- `result.transactions` and `result.pagination`: ordered transaction page, page size, total count, total pages and `hasMore`.
- `result.breakdown`: sorted groups with stable keys, totals, counts and percentages; daily trends are ordered by date. Dates with no recorded expenses are omitted.
- `result.comparison`: current/previous totals, delta, percentage (null when the baseline is zero), labelled comparison scope, optional comparison payment method, and factual changes by group.
- `result.budgets`, `result.budgetScope`, `result.budgetSummary`: remaining amounts and full calendar-month usage across all payment methods. Current-month daily allowances use only the recorded category budgets and include today; they are not available bank balances.
- `clarification`: the missing/ambiguous field and valid choices. `result.actions` and `followUps` contain labels/messages suitable for future UI buttons.
- `expenses`: batch additions; `updatedExpense` or `deletedExpenseId`: correction/undo mutations. The frontend must reconcile these fields or refresh its ledger after these newer operations. They are deliberately not returned as `expense`, which the current client blindly prepends.
- `context`: conversation ID, time zone, expiry and model status (`not-used`, `used`, `unavailable`).

The current frontend continues to display text and legacy cards. Rendering the new charts, context chips and actions, sending request/thread IDs, and reconciling batch/update/delete mutations requires a separate frontend change.

## Execution and model boundaries

1. Validate the request and resolve the authenticated user's expiring thread.
2. Serialize requests for the same user, including across threads, to prevent duplicate-check/create races inside one process.
3. Interpret common requests with deterministic parsing. Use Gemini for unrecognized language, with the previous analysis plan and saved category/method names.
4. Runtime-validate model output with Zod. A model plan cannot authorize a write without an explicit expense command or pending user action. Reject hypothetical, negated, ambiguous or invalid writes.
5. Resolve exact names before unique partial matches. Never replace an explicitly unknown payment method with another method.
6. Resolve date presets to actual dates before reading data. A normal month query never implies a card billing cycle.
7. Filter the complete ledger and compute totals, breakdowns, comparisons and budget usage in server code using rounded minor units. There is no second model call to calculate or phrase numbers from a transaction sample.

The model call has a 10-second timeout. Provider errors or invalid model output open a 60-second cooldown; supported deterministic requests keep working without provider access. Unrecognized requests return guidance rather than a guessed write. Raw user content and ledger data are not logged by this pipeline.

## Conversations and writes

Analysis context retains resolved filters and periods. For example:

1. “Show food expenses this month.”
2. “Only Personal UPI.”
3. “And last month?”
4. “Compare with the previous month.”

A new expense command starts with fresh fields and does not inherit analysis filters or action consent. Clarifications can collect the amount, payment method, category or a specific date. Specifying an entire month for an expense asks for its actual date instead of inventing the first day.

Fully specified single expenses are validated with the same schema as manual entry. Indian/Western comma notation is supported. Negative, zero, non-finite, excessive-precision amounts and invalid calendar dates are rejected. Currency conversion is not performed.

An identical recent entry asks whether to save another. Multi-expense commands return a review first, then “Save all” records them. Batches are **resumable, not atomic**: if storage fails after some entries save, the response reports progress and offers retry/cancel. Retrying remaining items uses stable write keys.

“Actually make that 500” updates the recent chat expense. “Undo” removes the last chat addition or restores the previous values of a correction. Snapshot preconditions are checked again inside datastore updates/deletes; a stale action cannot overwrite an external edit. For batches, undo applies to the last item, not the entire batch.

Firestore chat creation uses a deterministic expense ID and a transaction with a user-scoped `expenseRequests` receipt. Receipt documents contain only the expense ID and creation timestamp. They survive expense deletion so an old retry cannot resurrect an undone expense. Different values with the same key are rejected. Requests without idempotency keys retain normal UUID creation.

Context is process-local, bounded to 1,000 sessions and 2,000 recent response replays per datastore, and expires after 30 minutes of inactivity. Pending write actions and correction/undo targets expire after 5 minutes. Deployments with multiple workers need a shared conversation/lock store (or sticky sessions) for cross-worker conversation continuity; Firestore write-key protection is durable independently of conversation memory. A server restart clears conversational context. The current frontend does not send explicit request IDs, so it gets recent-duplicate clarification rather than full request replay.

## Supported requests

- Month-to-date, previous month, rolling day windows, today/yesterday, weeks/weekends, last weekdays, named months, ISO dates/ranges and all recorded dates.
- Category, merchant, payment type or exact method, inclusive/exclusive amount bounds, largest/smallest ordering and top-N transaction pages.
- Category, merchant and payment-method breakdowns, plus daily recorded spending trends.
- Period comparisons, two named payment methods in the same period, and subsequent drill-down or explanation of recorded changes.
- Current/previous/named-month card billing cycles; missing closing-day guidance points to Payments.
- Historical/current monthly budgets with full-month usage, remaining amounts and current-month daily allowances.
- Explicit additions, reviewed batches, recent corrections and undo.

Outstanding balances, repayments, bank balances, income, transfers, automatic currency conversion, subscription commitments and causal explanations are not inferred from the expense ledger. Recurring-charge predictions and general multi-record editing/deletion are not implemented.

## Files and verification

- `server/src/services/ai/assistant.ts`: orchestration, conversation lifecycle, actions and response contract.
- `chat-plan.ts`: validated plan schema, names, dates and deterministic language parsing.
- `chat-analytics.ts`: filtering, minor-unit aggregation, comparisons and monthly budgets.
- `chat-model.ts`: optional bounded Gemini plan extraction and cooldown.
- `server/src/routes/chat.ts`, `server/src/schemas/domain.ts`: HTTP request validation and shared expense validation.
- `server/src/lib/data-store.ts`: idempotent creation and conditional mutations for memory/Firestore.
- `server/test/chat.test.mjs`: isolated regression tests, including HTTP requests against an ephemeral local server. Fixtures do not use real accounts or provider calls.

Run `npm --workspace server test`. It builds the server before running Node's test runner. Live Gemini behavior and Firestore transactions require separate provider/emulator verification; the regression suite uses injected model plans and memory stores.
