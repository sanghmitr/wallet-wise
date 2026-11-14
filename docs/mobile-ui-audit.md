# Mobile UX audit — Wallet Wise

Reviewed November 14, 2026. Audience is inferred from the data model: people logging everyday expenses, budgets, cards, UPI, and cash. No usability study was conducted.

## Evidence and priorities

| Priority | Screen | Observed problem | Consequence | Change |
|---|---|---|---|---|
| High | Dashboard / transaction history | Phone screenshot and code show amount above the title baseline, two actions under each amount, repeated date count/day totals. Last-row borders disappear for single-item groups. | Difficult to associate amounts with expenses; sparse and cluttered at once. | Stable grid, category icons, one amount per expense, bounded date bands, row separators; edit by tapping row, secondary actions in named menu. Totals remain for multi-item days. |
| High | Dashboard filters / expense entry | Disclosure plus two native selects; labels truncate on phone. Frequent category selection requires opening another UI. | Extra steps, hidden options, poor recognition. | Direct horizontal category/method choices; wrapped category choices on entry; hide redundant filter when only one method exists. Native dates and currency remain appropriate. |
| High | Categories | New/Edit scroll to an editor after the entire list. Eight large cards precede it. | User loses the selected item's context and must navigate back after editing. | Focused native dialog sheet, compact rows, persistent named actions, explicit selected color/icon semantics. |
| High | Profile | Account metrics occupy much of first screen. Payment history card is role=button with nested edit/delete controls. | Main purpose is delayed; keyboard activation can trigger parent navigation. | Compact identity, explicit Add method, separate history link and named actions; editor in dialog sheet. |
| High | Budgets | Analysis and limit management shared a long flow; repeated 'Budget tracked' labels competed with names and amounts. Zero-limit categories could say 'well within target'; fetch errors became empty results. | Scanning and reaching the relevant task required unnecessary reading and scrolling; status could mislead. | Separate Overview / Categories / Budget tabs. Put the expense chart in Overview and editable limits in Budget. Align amounts and add ranked striped fills. Mark excluded categories only. Distinguish failed loads and no-limit states; save limits explicitly in a sheet. |
| Medium | Payment history | Cash type repeated in header and separate type tile; three stacked metadata tiles and descriptive prose before two filter rows. | Almost no history visible initially. | Compact identity, one spending total, last-used metadata, direct category choices; remove redundant fixed-method field. |
| Medium | Assistant | Suggestions mention HDFC when guest only has Cash. Large introduction; composer placeholder wraps across lines. Suggestions send immediately. | Suggestions can be invalid or surprising; screen dominated by supporting UI. | Account-independent suggestions that draft before sending, compact introduction and composer, correct bottom safe-area offset, labeled textarea. |
| Medium | Shared accessibility | Category icon/color and management action buttons lack names; desktop actions appear only on hover. | Screen reader and keyboard users cannot identify or discover actions. | Named controls, pressed semantics, persistent management actions. |
| Low | Copy / visual system | Repeated uppercase eyebrows, financial 'curation' copy, glowing charts/tips, very large arbitrary radii. | Too much emphasis on secondary information. | Short task-oriented copy and reusable bounded controls; further normalization of untouched management/preferences styles can follow. |

## Constraints and remaining checks

All six authenticated routes were inspected in Chrome iPhone 16 emulation (393×852), including screenshots; expense entry was inspected as well. No expenses were saved or deleted during this audit. Credit-card-specific billing views were inspected in source, because this guest account only contains Cash. Error, loading, and empty states were inspected in source; they were not all induced live. Native on-device keyboards, VoiceOver/TalkBack, installed standalone mode, Android back behavior, and offline behavior need physical-device verification. This app still requires the backend for writes.

Keep borders when they communicate grouping; reducing visual noise does not mean removing structure. Optimize frequent choices for direct manipulation, and reserve progressive disclosure for secondary actions. Preserve truthful totals and existing backend contracts.

## Budgets reference refinement

The user's mobile analytics reference informed the placement and hierarchy; the audience and preference for quick one-handed review remain assumptions, not usability-study findings. The implemented Overview, Categories, and Budget tabs were visually inspected at 393×852 in Chrome iPhone emulation. A refinement corrected an excessively thin chart bar, duplicate calendar icon, extra category spacing, and sort-menu dismissal. Motion respects reduced-motion preferences. Five helper tests cover ranking, zero-spend values, selected-month aggregation, missing months, and year boundaries. Build and whitespace checks pass. Physical iOS/Android behavior and write/error workflows were not exercised during this refinement.
