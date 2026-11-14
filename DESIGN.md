# Wallet Wise — a calm financial ledger

Audience: individuals tracking everyday expenses, category budgets, and payment methods, including Indian UPI and card users. This is inferred from the product model, not user research.

Keep the established Wallet Wise name, wallet symbol, Sora typography, and indigo accent. The product should feel clear, dependable, and composed. Prioritize recording an expense, understanding spending, and reviewing transactions.

## Reusable rules
- Canvas: #f6f7f9; surface: #ffffff; ink: #191c1f; secondary text: #535c69; accent: #4f55f1. Keep corresponding dark theme tokens.
- Sora for headings and body; tabular numerals for money. Heading scale: 28–32px page, 18–20px section, 14px body, 12px supporting text.
- Use a 4px spacing grid: 8px control gaps, 16px related groups, 24px panels, 32px major sections.
- Panels: 12px radius, subtle 1px boundary, no ambient shadow or glass. Inputs/buttons: 8px radius; 44px minimum touch targets. Reserve pills for status.
- Indigo identifies the primary action and selected state. Category colors belong to small category icons, never full transaction surfaces. Status always includes text.
- Desktop: persistent narrow navigation, summary above a transaction ledger and supporting insights. Mobile: stack content; do not hide budget context in a carousel.
- Show accurate empty states and honest errors. No fabricated progress, decorative metrics, glowing assistants, or inactive controls.
- Visible keyboard focus, labeled fields, pressed states, reduced-motion support. Preserve all data, filters, routes, and API contracts.

This supersedes the exploratory visual guidance under stitch/linear_ledger for the application UI.

## Phone PWA is the primary experience
Design for quick one-handed sessions on iPhone and Android at 320–430px widths. Desktop is an adaptation. Use a compact sticky brand header and an edge-to-edge bottom tab bar with a prominent Add action. Respect all safe-area insets in portrait and landscape. Keep total spending and a compact budget summary visible in the initial flow; transaction filters expand on demand. Use at least 44px targets and 16px form text to avoid iOS input zoom. Expense entry fills the dynamic viewport, scrolls its form independently, and keeps Save in a dedicated footer. Do not imply offline writes: the current backend still requires a connection.

## Audit corrections
See docs/mobile-ui-audit.md for evidence across all authenticated routes. Frequent category and method choices use direct chips; native pickers remain for dates/currency. Ledger rows have a fixed icon column, flexible title column, right-aligned amount, and separate secondary-action trigger. Use date bands and visible separators; suppress duplicated totals on one-expense days. Category/payment editors open in native dialog sheets rather than scrolling beyond a list. Put editable budget limits before charts and history before repeated metadata.

## Typography and card workspace
Use Sora consistently with 400 body, 500 labels/controls, and 600 titles and emphasis; avoid 700–900 weight jumps. Routed page titles share the page-title scale (24px phone, 30px larger screens), sections use 18px, and primary monetary values use 28px with tabular numerals. Form controls inherit the same family; phone inputs remain 16px.

The /cards route is a first-class mobile destination for credit-card spending. Card selection, period selection, and Analytics / Transactions / Manage cards views are direct chips. Current/previous cycle aggregates apply each card's own closing day. Missing closing days must be disclosed. Calendar trends are explicitly independent of the selected billing window. Totals cover logged expenses through today, and must never imply a bank balance, repayment status, credit utilization, or payment due amount.

## Simplified navigation — current structure
This replaces the earlier standalone Cards/Categories/Profile arrangement.
- Home: record and find expenses.
- Budgets (/budgets): monthly limits and category management. The Add category button opens the simple name/budget form; icon and color are optional. Categories lives under Budgets, not Profile or a main navigation tab.
- Payments (/payments): all cards, UPI accounts, and cash wallets. Start on Payment methods with explicit Add, Edit, and Delete controls; Spending and Transactions are separate views. Credit-card cycle analytics remain available when a credit card is selected. Profile contains no payment CRUD.
- Profile: account identity, currency, appearance, and sign out.
- Keep /cards, /categories, and /profile/payment-methods/:id as redirects so old links continue to work.

First-use copy should explain the immediate next action. A category organizes an expense and can carry a budget limit; a payment method records how it was paid. Avoid sending people to account settings to perform either task.

## Budgets analytics layout
This supersedes the earlier limits-before-chart guidance. The reference-led Budgets workspace uses Overview / Categories / Budget tabs in one compact segmented toolbar, without a visible 'Budget settings' label. Month selection persists across tabs. Overview places a six-month expense chart first (no income series), then expense/remaining-budget totals, then ranked categories. Category bars represent share of spending; Budget-tab bars represent usage against that category's limit. Show saved category accents on icons and striped fills; reserve red for exceeded limits. Show an exclusion indicator only for excluded categories, without repeating 'Budget tracked' on every row. Animate active-tab position, view entry, and bar growth, respecting reduced motion. Limits save explicitly in a sheet, not on blur.

## Home and Payments consistency
Home combines total spending, comparison, and monthly budget context into one panel. Keep Transactions immediately below it; Insights is an adjacent tab, rather than a second stack of repeated totals. Show budget usage against the actual current calendar month independently of custom spending dates. Payment selection stays directly accessible; category and advanced period filters open a focused sheet, with active selections visible and removable outside it. Payments opens on Methods, whose rows pair each payment name with its monthly spending and one secondary-actions menu. Spending / Transactions reuse the same method and period selection. Preserve individual credit-card cycle calculations and explicit missing-closing-day states.

All three destinations share one segmented control, panel boundaries, title scale, and 16px rhythm. Use short view-entry fades, a moving selected-tab surface, animated fills, sheet entrance, and pressed feedback across shared controls. Avoid perpetual or decorative motion; disable movement for reduced-motion users. Keep 44px touch targets and 16px native form text.

## Distinct jobs for each view — current direction
This supersedes the earlier Home chart/category lists and separate budget/spending/history tabs. Home Insights explains habits through a daily spending line, active-day narrative, largest-expense observation, and a proportional payment strip. It uses the selected dates and actual expenses; never invent advice or projections. Home's filter sheet always includes payment selection. Budgets has Overview (chart, summary, all categories with editable limits) and Categories (alphabetical icon tiles grouped by budget inclusion; no dates or amounts). Payments has Methods and Activity; Activity combines one filtered spending total, a compact category doughnut, and the matching ledger. Existing query links remain valid.

## Public landing page
Use the supplied fintech recording's editorial restraint: a quiet navigation bar, generous centered type, a landscape-led hero framing a genuine product preview, three concise product stories, one oversized feature composition, and a clear final sign-in. Carry Sora, the wallet mark, indigo, white/mineral surfaces, and the app's precise financial rows into the public site. Original moss-and-stone photography provides the natural material contrast seen in the reference; live HTML supplies all interface content. Label example data, preserve Google and guest entry, and avoid fabricated success metrics, banking integrations, testimonials, and security claims. Motion is a short entrance and scroll reveal; reduced-motion users get a stationary layout. The public /welcome route also works while signed in, with an Open my wallet action, so reviewing the site never requires abandoning a guest session.

### AI and expense entry take priority
This replaces the nature-led landing direction above. State the product purpose immediately: Track expenses. Add them with AI. Put a clearly illustrative AI conversation alongside the headline, showing message-to-expense entry, spend queries, and budget checks. Explain manual entry as an equally available option. Use code-native receipt, card, and ledger artwork with the existing indigo/neutral palette instead of landscape photography. Keep the full product preview and author footer. Motion should explain the conversation sequence: short staggered messages, a saved-expense result, smooth user-triggered example changes, and eased scroll reveals; reserve dimensions and respect reduced motion. Landing examples do not submit chat requests or write financial data.

### Presentation and motion
At the user's request, omit visible example/disclaimer labels in the product illustrations. AI preview tabs rotate every 7 seconds and product tabs every 8 seconds. Rotation stops during pointer/keyboard interaction, offscreen, in a background browser tab, or with reduced motion; expose a pause/resume control. Preserve manual tab selection. Below the hero, alternate indigo-tinted surfaces, a neutral ledger backdrop, and a dark payment section. Scroll-linked transaction paths and a slight phone lift provide motion without continuous decorative loops. Keep diagrams behind text and preserve the feature cards' shared row heights.
