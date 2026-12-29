# Task checklist — Complete Admin Upgrade

Status: **Not started**. Scope approved; this review draft is not implementation authorization. Follow [plan](plan.md), [spec](../SPEC.md) and [module map](../CAPABILITY-MAP.md). New files in parentheses are proposed; verify actual paths and split any task touching >5 files before implementation. Tasks are ordered; no production changes. For gated tasks, record explicit owner decision and do not mark complete if deferred. For checks, run each semicolon-separated command separately (failure blocks completion). At every checkpoint run npm run check and npm run build, review results with owner before next group. Every task remains unchecked.

## Foundation & design

### T01 — Baseline fixtures and visual contract
- [ ] Complete task.
- **Module:** [design-system](../SPEC-design-system.md)
- **Description:** Capture local/mocked landing EN/SI/TA, login and admin renders at 320/390/768/1280; record source baseline and body/HTML size, query/API behavior and current section/IDs.
- **Dependencies:** None
- **Acceptance criteria:**
  - [ ] Capture local/mocked landing EN/SI/TA, login and admin renders at 320/390/768/1280; record source baseline and body/HTML size, query/API behavior and current section/IDs.
  - [ ] Add regression tests for initial login no-data, known existing routes and visible controls; no live data.
- **Verification:**
  - [ ] npm test -- tests/landingPage.test.ts tests/adminAuth.test.ts tests/adminDesign.test.ts
  - [ ] npm run build
  - [ ] Manual: Review fixtures and known UI gaps.
- **Files likely touched:** `tests/landingPage.test.ts`, `tests/adminAuth.test.ts`, `tests/adminDesign.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T02 — Shared brand tokens
- [ ] Complete task.
- **Module:** [design-system](../SPEC-design-system.md)
- **Description:** Generate reusable CSS tokens from existing brandIdentity.json; landing visual output remains stable; admin tokens use exact primary palette.
- **Dependencies:** T01
- **Acceptance criteria:**
  - [ ] Generate reusable CSS tokens from existing brandIdentity.json; landing visual output remains stable; admin tokens use exact primary palette.
  - [ ] Cover token serialization and theme/brand regression; no dependency changes.
- **Verification:**
  - [ ] npm test -- tests/adminDesign.test.ts tests/landingPage.test.ts
  - [ ] npm run build
  - [ ] Manual: Compare landing snapshots and token swatches.
- **Files likely touched:** `src/brandIdentity.json`, `src/admin/brandStyles.ts (new)`, `src/landingPage.ts`, `src/adminPage.ts`, `tests/adminDesign.test.ts`
- **Estimated scope:** M (3–5 files)

### T03 — Branded login
- [ ] Complete task.
- **Module:** [design-system](../SPEC-design-system.md)
- **Description:** Replace old green/gold login theme with shared styles and accessible field/error/focus states.
- **Dependencies:** T02
- **Acceptance criteria:**
  - [ ] Replace old green/gold login theme with shared styles and accessible field/error/focus states.
  - [ ] Existing login route, auth flow, CSP/no-store/noindex and anonymous data isolation remain unchanged.
- **Verification:**
  - [ ] npm test -- tests/adminAuth.test.ts tests/adminDesign.test.ts
  - [ ] npm run build
  - [ ] Manual: Keyboard, wrong secret, phone and desktop.
- **Files likely touched:** `src/adminPage.ts`, `src/admin/brandStyles.ts`, `tests/adminDesign.test.ts`, `tests/adminAuth.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T03
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Navigation & component consistency

### T04 — Responsive admin shell
- [ ] Complete task.
- **Module:** [design-system](../SPEC-design-system.md)
- **Description:** Render sidebar/topbar, accessible mobile navigation and section anchor compatibility; only working links displayed.
- **Dependencies:** T02, T03
- **Acceptance criteria:**
  - [ ] Render sidebar/topbar, accessible mobile navigation and section anchor compatibility; only working links displayed.
  - [ ] At all target sizes no body overflow and no missing existing controls; focus and Escape supported.
- **Verification:**
  - [ ] npm test -- tests/adminDesign.test.ts tests/adminAuth.test.ts
  - [ ] npm run build
  - [ ] Manual: Check all anchors/mobile menu/keyboard.
- **Files likely touched:** `src/adminPage.ts`, `src/admin/shell.ts (new)`, `src/admin/brandStyles.ts`, `tests/adminDesign.test.ts`
- **Estimated scope:** M (3–5 files)

### T05 — Common operational components and charts
- [ ] Complete task.
- **Module:** [design-system](../SPEC-design-system.md)
- **Description:** Define semantic cards/buttons/badges/tables/loading/error/empty states and chart tokens; chart labels and table alternative maintained.
- **Dependencies:** T04
- **Acceptance criteria:**
  - [ ] Define semantic cards/buttons/badges/tables/loading/error/empty states and chart tokens; chart labels and table alternative maintained.
  - [ ] Migrate overview and key existing sections incrementally without changing control IDs/handlers or CSP; remaining section conversion happens in owner modules.
- **Verification:**
  - [ ] npm test -- tests/adminDesign.test.ts tests/adminAuth.test.ts
  - [ ] npm run build
  - [ ] Manual: Contrast and keyboard, chart legend and values.
- **Files likely touched:** `src/admin/components.ts (new)`, `src/adminPage.ts`, `src/adminChart.ts`, `tests/adminDesign.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T05
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Identity and authorization foundation

### T06 — Permission contract and route inventory
- [ ] Complete task.
- **Module:** [identity-security](../SPEC-identity-security.md)
- **Description:** Review provider/role/service-client decisions with owner; map every protected route/method to explicit permissions, including aliases, no unmapped grant.
- **Dependencies:** T04
- **Acceptance criteria:**
  - [ ] Review provider/role/service-client decisions with owner; map every protected route/method to explicit permissions, including aliases, no unmapped grant.
  - [ ] Add centralized authorization/policy unit tests against verified mock principal; preserve existing legacy tests without weakening callbacks.
- **Verification:**
  - [ ] npm test -- tests/adminPermissions.test.ts tests/adminAuth.test.ts
  - [ ] npm run build
  - [ ] Manual: Owner signs off role matrix and provider choice before next task.
- **Files likely touched:** `src/admin/authorization.ts (new)`, `src/bot/accessControl.ts`, `src/apiRoutes.ts`, `tests/adminPermissions.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T07 — Verified individual admin sessions
- [ ] Complete task.
- **Module:** [identity-security](../SPEC-identity-security.md)
- **Description:** After provider approval, verified subject and enabled role determine identity; signed/revocable session with expiry, secure attributes and no secret leakage; role change enforced.
- **Dependencies:** T06
- **Acceptance criteria:**
  - [ ] After provider approval, verified subject and enabled role determine identity; signed/revocable session with expiry, secure attributes and no secret leakage; role change enforced.
  - [ ] Legacy service actor is distinguished, scoped and transitional; no privilege escalation from arbitrary headers/cookies.
- **Verification:**
  - [ ] npm test -- tests/adminAuth.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock provider success/invalid token/revoked identity/login/logout.
- **Files likely touched:** `src/adminSession.ts`, `src/admin/authorization.ts`, `src/admin/identity.ts (new)`, `src/apiRoutes.ts`, `tests/adminPermissions.test.ts`
- **Estimated scope:** M (3–5 files)

### T08 — Protect web mutations and legacy routes
- [ ] Complete task.
- **Module:** [identity-security](../SPEC-identity-security.md)
- **Description:** Every mapped request enforces permission and IP/rate policy, cookie writes Origin/CSRF, safe validation and cache/CSP rules; do not break verified machine consumers.
- **Dependencies:** T07
- **Acceptance criteria:**
  - [ ] Every mapped request enforces permission and IP/rate policy, cookie writes Origin/CSRF, safe validation and cache/CSP rules; do not break verified machine consumers.
  - [ ] Negative tests for direct API/aliases, foreign Origin, missing token, invalid permission and expired session.
- **Verification:**
  - [ ] npm test -- tests/adminPermissions.test.ts tests/adminAuth.test.ts
  - [ ] npm run build
  - [ ] Manual: Review route-by-route access matrix and legacy transition.
- **Files likely touched:** `src/apiRoutes.ts`, `src/admin/authorization.ts`, `src/adminSession.ts`, `tests/adminPermissions.test.ts`, `tests/adminAuth.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T08
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Audit & sensitive data

### T09 — Audit event persistence
- [ ] Complete task.
- **Module:** [identity-security](../SPEC-identity-security.md)
- **Description:** Review existing logAdminAction shape; after schema approval use existing facility or additive migration for verified actor/type, action/target, request/time/reason/outcome; no secrets.
- **Dependencies:** T07, T08
- **Acceptance criteria:**
  - [ ] Review existing logAdminAction shape; after schema approval use existing facility or additive migration for verified actor/type, action/target, request/time/reason/outcome; no secrets.
  - [ ] Audit persistence failure handling defined for privileged mutations, never falsely claim success; fixtures verify attribution and append-only application behavior.
- **Verification:**
  - [ ] npm test -- tests/adminPermissions.test.ts tests/db.test.ts; npm run validate:migrations
  - [ ] npm run build
  - [ ] Manual: Inspect audit fixtures, schema compatibility and data minimization.
- **Files likely touched:** `src/db.ts`, `src/admin/audit.ts (new)`, `migrations/ (new file only if approved)`, `tests/adminPermissions.test.ts`
- **Estimated scope:** M (3–5 files)

### T10 — Role-aware shell and masked payment settings
- [ ] Complete task.
- **Module:** [identity-security](../SPEC-identity-security.md)
- **Description:** Shell reflects verified role and permission; inaccessible modules not shown but backend still gates. Missing identity no private data.
- **Dependencies:** T05, T07, T08
- **Acceptance criteria:**
  - [ ] Shell reflects verified role and permission; inaccessible modules not shown but backend still gates. Missing identity no private data.
  - [ ] Replace raw bank/wallet/contact values with masked/configuration status; protected DTO and tests prove no secret/security code in HTML/API.
- **Verification:**
  - [ ] npm test -- tests/adminPermissions.test.ts tests/adminDesign.test.ts
  - [ ] npm run build
  - [ ] Manual: Check support/operator/super admin fixture views.
- **Files likely touched:** `src/admin/shell.ts`, `src/adminPage.ts`, `src/apiRoutes.ts`, `tests/adminPermissions.test.ts`, `tests/adminDesign.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T10
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Reliable overview data

### T11 — Sri Lanka time range and KPI data contract
- [ ] Complete task.
- **Module:** [overview](../SPEC-overview.md)
- **Description:** Implement shared period helper for 1–90 days, half-open UTC instants based on Asia/Colombo; exact cents and named all-time vs period metrics.
- **Dependencies:** T08
- **Acceptance criteria:**
  - [ ] Implement shared period helper for 1–90 days, half-open UTC instants based on Asia/Colombo; exact cents and named all-time vs period metrics.
  - [ ] Fixture true zeros and boundary at 18:30Z; count query errors distinct from empty.
- **Verification:**
  - [ ] npm test -- tests/adminOverview.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Verify exact LKR/cents and today date basis.
- **Files likely touched:** `src/admin/period.ts (new)`, `src/db.ts`, `src/admin/overview.ts (new)`, `tests/adminOverview.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T12 — Overview rendering with explicit failure states
- [ ] Complete task.
- **Module:** [overview](../SPEC-overview.md)
- **Description:** New section DTO/SSR renders real KPI/ticket/alert status; failures shown unavailable/stale rather than zero or live.
- **Dependencies:** T10, T11
- **Acceptance criteria:**
  - [ ] New section DTO/SSR renders real KPI/ticket/alert status; failures shown unavailable/stale rather than zero or live.
  - [ ] No redundant overview query or full R2 scan; route requires proper permission and existing dashboard contracts preserved.
- **Verification:**
  - [ ] npm test -- tests/adminOverview.test.ts tests/apiRoutes.test.ts
  - [ ] npm run build
  - [ ] Manual: Simulate DB, R2 and Telegram outages.
- **Files likely touched:** `src/admin/overview.ts`, `src/adminPage.ts`, `src/apiRoutes.ts`, `src/db.ts`, `tests/adminOverview.test.ts`
- **Estimated scope:** M (3–5 files)

### T13 — Independent refresh and date filtering
- [ ] Complete task.
- **Module:** [overview](../SPEC-overview.md)
- **Description:** Client/API share filter/timezone/metric state; request sequencing, backoff, pause hidden tab and session handling; no overlap or false fresh timestamps.
- **Dependencies:** T12
- **Acceptance criteria:**
  - [ ] Client/API share filter/timezone/metric state; request sequencing, backoff, pause hidden tab and session handling; no overlap or false fresh timestamps.
  - [ ] Date controls and pending links preserve search parameters; no paid provider calls on load/filter.
- **Verification:**
  - [ ] npm test -- tests/adminOverview.test.ts tests/apiRoutes.test.ts
  - [ ] npm run build
  - [ ] Manual: Rapid filter switches, hidden tab, 401/403, stale recovery.
- **Files likely touched:** `src/admin/overview.ts`, `src/adminPage.ts`, `src/apiRoutes.ts`, `tests/adminOverview.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T13
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Transaction records and evidence

### T14 — Deposit/withdrawal listing
- [ ] Complete task.
- **Module:** [transactions](../SPEC-transactions.md)
- **Description:** Read-only list uses existing filtered D1 lookup; kind/status/date/query/sort/page bounded, stable ordering and allowed columns only.
- **Dependencies:** T08, T12
- **Acceptance criteria:**
  - [ ] Read-only list uses existing filtered D1 lookup; kind/status/date/query/sort/page bounded, stable ordering and allowed columns only.
  - [ ] Render exact counts and two-decimal LKR, empty/error separately; anonymous/wrong-role/direct URL denied.
- **Verification:**
  - [ ] npm test -- tests/adminTransactions.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Review paging, status filters and search against fixture records.
- **Files likely touched:** `src/db.ts`, `src/admin/transactions.ts (new)`, `src/apiRoutes.ts`, `tests/adminTransactions.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T15 — Transaction detail and scoped receipts
- [ ] Complete task.
- **Module:** [transactions](../SPEC-transactions.md)
- **Description:** Render safe detail/audit and payment metadata; resolve receipt via record ownership/authorization instead of arbitrary object key; no raw codes or account credentials.
- **Dependencies:** T09, T14
- **Acceptance criteria:**
  - [ ] Render safe detail/audit and payment metadata; resolve receipt via record ownership/authorization instead of arbitrary object key; no raw codes or account credentials.
  - [ ] Unauthorized and mismatched object/record denied; private no-store proxy displays valid receipt/missing safely.
- **Verification:**
  - [ ] npm test -- tests/adminTransactions.test.ts tests/adminAuth.test.ts
  - [ ] npm run build
  - [ ] Manual: Inspect fixtures for metadata minimization and receipt access.
- **Files likely touched:** `src/admin/transactions.ts`, `src/apiRoutes.ts`, `src/db.ts`, `src/r2Storage.ts`, `tests/adminTransactions.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T15
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Guarded review and safety integrity

### T16 — Restriction lookup integrity
- [ ] Complete task.
- **Module:** [transactions](../SPEC-transactions.md)
- **Description:** Trace all existing deposit entry points, distinguish DB failure from absent safety prefs, fail conservatively when required checks are unavailable.
- **Dependencies:** T15
- **Acceptance criteria:**
  - [ ] Trace all existing deposit entry points, distinguish DB failure from absent safety prefs, fail conservatively when required checks are unavailable.
  - [ ] Tests prove existing restriction/limits apply, opted-out state preserved, legitimate withdrawals/support not refused solely for exclusion.
- **Verification:**
  - [ ] npm test -- tests/adminTransactions.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Review every deposit entry and local failure fixtures; split further if more files needed.
- **Files likely touched:** `src/db.ts`, `src/cashier.ts`, `src/bot/transactions.ts`, `one additional verified guard if needed`, `tests/adminTransactions.test.ts`
- **Estimated scope:** M (3–5 files)

### T17 — Shared transaction state transition service (gated)
- [ ] Complete task.
- **Module:** [transactions](../SPEC-transactions.md)
- **Description:** After owner approves existing manual financial review semantics, identify current Bot action implementation; extract shared conditional review with immutable amount, audit and idempotent outcome; no new payout.
- **Dependencies:** T09, T15, T16
- **Acceptance criteria:**
  - [ ] After owner approves existing manual financial review semantics, identify current Bot action implementation; extract shared conditional review with immutable amount, audit and idempotent outcome; no new payout.
  - [ ] Local concurrent Bot/web test proves only one PENDING transition wins; rejected reason and status persist, stale 409. If not approved retain read-only, do not proceed with T18.
- **Verification:**
  - [ ] npm test -- tests/adminTransactions.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Review local D1 race fixture; no real funds.
- **Files likely touched:** `src/db.ts`, `src/admin/transactionReview.ts (new)`, `existing bot review handler (resolve before editing)`, `tests/adminTransactions.test.ts`
- **Estimated scope:** M (3–5 files)

### T18 — Authorized web review controls (gated)
- [ ] Complete task.
- **Module:** [transactions](../SPEC-transactions.md)
- **Description:** Only permitted verified actor can confirm existing legal/approved state transition; expected status/idempotency key/CSRF checked and separate notification state shown.
- **Dependencies:** T17
- **Acceptance criteria:**
  - [ ] Only permitted verified actor can confirm existing legal/approved state transition; expected status/idempotency key/CSRF checked and separate notification state shown.
  - [ ] No bulk approval, amount edits, transfer, or bypass; query refresh on conflict; user preferences honored and retry deduped.
- **Verification:**
  - [ ] npm test -- tests/adminTransactions.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Confirm deny/approve/reject/conflict fixture paths and audit.
- **Files likely touched:** `src/admin/transactions.ts`, `src/apiRoutes.ts`, `src/admin/transactionReview.ts`, `existing notification service (resolve before editing)`, `tests/adminTransactions.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T18
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## User lookup and responsible-use visibility

### T19 — Minimized user list and profile
- [ ] Complete task.
- **Module:** [users](../SPEC-users.md)
- **Description:** Search exact ID or username; bounded paging, detail with language/account metadata and permitted transaction summary; no sensitive fields/raw rows.
- **Dependencies:** T10, T14, T15
- **Acceptance criteria:**
  - [ ] Search exact ID or username; bounded paging, detail with language/account metadata and permitted transaction summary; no sensitive fields/raw rows.
  - [ ] Role-specific projection and page auth; missing/empty/unavailable distinct.
- **Verification:**
  - [ ] npm test -- tests/adminUsers.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Support vs operator views; masked identity and true empty states.
- **Files likely touched:** `src/admin/users.ts (new)`, `src/db.ts`, `src/apiRoutes.ts`, `tests/adminUsers.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T20 — Read-only safety preferences in profile
- [ ] Complete task.
- **Module:** [users](../SPEC-users.md)
- **Description:** Show age-confirmation/terms, self-exclusion, cooling-off, limit/notification prefs with explicit unknown; distinguish confirmation from verification.
- **Dependencies:** T19
- **Acceptance criteria:**
  - [ ] Show age-confirmation/terms, self-exclusion, cooling-off, limit/notification prefs with explicit unknown; distinguish confirmation from verification.
  - [ ] No web toggle to lift restrictions, raise limits, mark age confirmed or opt in; permission checks on detail.
- **Verification:**
  - [ ] npm test -- tests/adminUsers.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Check restricted and unknown fixtures; unauthorized access.
- **Files likely touched:** `src/admin/users.ts`, `src/db.ts`, `tests/adminUsers.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T20
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Support case handling

### T21 — Ticket inbox
- [ ] Complete task.
- **Module:** [support](../SPEC-support.md)
- **Description:** GET bounded status/category/search/page validates enums and displays authorized counts and safe rows, no empty on DB error.
- **Dependencies:** T08, T10
- **Acceptance criteria:**
  - [ ] GET bounded status/category/search/page validates enums and displays authorized counts and safe rows, no empty on DB error.
  - [ ] Inbox active filters/empty/error and links to ticket detail; data minimized.
- **Verification:**
  - [ ] npm test -- tests/adminSupport.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Filter OPEN/PENDING/CLOSED and SAFETY fixtures.
- **Files likely touched:** `src/admin/support.ts (new)`, `src/apiRoutes.ts`, `src/db.ts`, `tests/adminSupport.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T22 — Ticket detail and thread
- [ ] Complete task.
- **Module:** [support](../SPEC-support.md)
- **Description:** Chronological safe message list with timestamps, paging and role-authorized detail; forbid arbitrary attachment URLs, use existing protected lookup if supported.
- **Dependencies:** T21
- **Acceptance criteria:**
  - [ ] Chronological safe message list with timestamps, paging and role-authorized detail; forbid arbitrary attachment URLs, use existing protected lookup if supported.
  - [ ] Escaped subjects/messages, not found/unauthorized/error distinct; no raw sensitive content in logs.
- **Verification:**
  - [ ] npm test -- tests/adminSupport.test.ts
  - [ ] npm run build
  - [ ] Manual: Check keyboard and fixture injection/attachment cases.
- **Files likely touched:** `src/admin/support.ts`, `src/apiRoutes.ts`, `src/db.ts`, `tests/adminSupport.test.ts`
- **Estimated scope:** M (3–5 files)

### T23 — Consistent reply and status service
- [ ] Complete task.
- **Module:** [support](../SPEC-support.md)
- **Description:** Resolve PATCH double-write status bug; shared operation persists explicit final state with reply and audit under conflict/replay protection; keep Bot behavior.
- **Dependencies:** T09, T22
- **Acceptance criteria:**
  - [ ] Resolve PATCH double-write status bug; shared operation persists explicit final state with reply and audit under conflict/replay protection; keep Bot behavior.
  - [ ] Bound body/message length and enum, no swallowed update failure; test CLOSE+reply, OPEN+reply, PENDING reply and duplicate request.
- **Verification:**
  - [ ] npm test -- tests/adminSupport.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Local DB fixture verifies persisted thread/state.
- **Files likely touched:** `src/db.ts`, `src/admin/supportService.ts (new)`, `src/apiRoutes.ts`, `tests/adminSupport.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T23
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Support delivery & reports foundations

### T24 — Preference-aware reply delivery
- [ ] Complete task.
- **Module:** [support](../SPEC-support.md)
- **Description:** Extract reusable preference-aware service from existing bot support delivery; existing durable retry records used, no real sends. Show saved vs sent/queued/opted out/failed.
- **Dependencies:** T23
- **Acceptance criteria:**
  - [ ] Extract reusable preference-aware service from existing bot support delivery; existing durable retry records used, no real sends. Show saved vs sent/queued/opted out/failed.
  - [ ] No duplicate messages after retry and no push on opted-out user; assignment/close/reopen actions permission/audit scoped.
- **Verification:**
  - [ ] npm test -- tests/adminSupport.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock Telegram failure/retry/opt-out; review state consistency.
- **Files likely touched:** `src/bot/supportSystem.ts`, `src/admin/supportService.ts`, `src/admin/support.ts`, `src/apiRoutes.ts`, `tests/adminSupport.test.ts`
- **Estimated scope:** M (3–5 files)

### T25 — Financial metric reconciliation
- [ ] Complete task.
- **Module:** [reports](../SPEC-reports.md)
- **Description:** Use canonical submitted and approved-record amounts/counts in integer cents; reconcile KPI, chart, row and API with labeled time basis; no false settled cash/profit.
- **Dependencies:** T11, T14
- **Acceptance criteria:**
  - [ ] Use canonical submitted and approved-record amounts/counts in integer cents; reconcile KPI, chart, row and API with labeled time basis; no false settled cash/profit.
  - [ ] Test approved/pending/rejected/fractional rows, SL date boundary and old API contract.
- **Verification:**
  - [ ] npm test -- tests/adminReports.test.ts tests/adminOverview.test.ts tests/db.test.ts
  - [ ] npm run build
  - [ ] Manual: Match fixture sums, exact net currency.
- **Files likely touched:** `src/db.ts`, `src/admin/reports.ts (new)`, `src/apiRoutes.ts`, `src/admin/overview.ts`, `tests/adminReports.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T26 — Report views and chart presentation
- [ ] Complete task.
- **Module:** [reports](../SPEC-reports.md)
- **Description:** Filter and chart/table display identical metric contract; count/LKR switch and accessible legend; distinguish unavailable, zero and no sample.
- **Dependencies:** T05, T25
- **Acceptance criteria:**
  - [ ] Filter and chart/table display identical metric contract; count/LKR switch and accessible legend; distinguish unavailable, zero and no sample.
  - [ ] Existing ROI/odds budget presentation includes actual sample/range/freshness; preserve UTC quota month and caps, no extra paid request.
- **Verification:**
  - [ ] npm test -- tests/adminReports.test.ts tests/adminDesign.test.ts
  - [ ] npm run build
  - [ ] Manual: Compare table and chart with fixture, mobile scroll.
- **Files likely touched:** `src/admin/reports.ts`, `src/adminChart.ts`, `src/adminPage.ts`, `tests/adminReports.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T26
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Reports access and branded Telegram tools

### T27 — Bounded audited CSV exports (gated)
- [ ] Complete task.
- **Module:** [reports](../SPEC-reports.md)
- **Description:** Only separately approved export permission, filter bounds and row cap, safe columns, formula escaping, no PII/receipt keys or secrets.
- **Dependencies:** T09, T25
- **Acceptance criteria:**
  - [ ] Only separately approved export permission, filter bounds and row cap, safe columns, formula escaping, no PII/receipt keys or secrets.
  - [ ] No-store and audit; overlimit narrows range, unauthorized rejected. No new export until retention/role approval.
- **Verification:**
  - [ ] npm test -- tests/adminReports.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Examine escaped CSV fixture and audit event.
- **Files likely touched:** `src/admin/reports.ts`, `src/apiRoutes.ts`, `src/admin/audit.ts`, `tests/adminReports.test.ts`
- **Estimated scope:** M (3–5 files)

### T28 — BotFather profile asset controls
- [ ] Complete task.
- **Module:** [telegram-website](../SPEC-telegram-website.md)
- **Description:** Existing photo preview/upload/reset/download and copy controls use new components; preserve signature/size and protected R2 behavior.
- **Dependencies:** T05, T08, T09
- **Acceptance criteria:**
  - [ ] Existing photo preview/upload/reset/download and copy controls use new components; preserve signature/size and protected R2 behavior.
  - [ ] Only authorized actors mutate, reset confirm and audit; errors/loading visible and public fallback/caching preserved.
- **Verification:**
  - [ ] npm test -- tests/adminAuth.test.ts tests/adminContent.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock custom/default image, invalid signature, reset.
- **Files likely touched:** `src/admin/telegramWebsite.ts (new)`, `src/adminPage.ts`, `src/apiRoutes.ts`, `tests/adminAuth.test.ts`, `tests/adminContent.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T29 — Telegram status and webhook controls
- [ ] Complete task.
- **Module:** [telegram-website](../SPEC-telegram-website.md)
- **Description:** Show observed webhook status without revealing config secrets; distinguish configured and healthy; setup restricted/confirm/audit.
- **Dependencies:** T08, T28
- **Acceptance criteria:**
  - [ ] Show observed webhook status without revealing config secrets; distinguish configured and healthy; setup restricted/confirm/audit.
  - [ ] Existing channel/status summary read-only and no new promotional automation; mocks only.
- **Verification:**
  - [ ] npm test -- tests/adminContent.test.ts tests/apiRoutes.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock safe health and denied setup.
- **Files likely touched:** `src/admin/telegramWebsite.ts`, `src/apiRoutes.ts`, `tests/adminContent.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T29
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Service drafts and site preview

### T30 — Service announcement draft manager
- [ ] Complete task.
- **Module:** [telegram-website](../SPEC-telegram-website.md)
- **Description:** List/edit/cancel bounded draft-only service posts; validate locale, date/URL/message and role; label DRAFT and never auto send.
- **Dependencies:** T09, T29
- **Acceptance criteria:**
  - [ ] List/edit/cancel bounded draft-only service posts; validate locale, date/URL/message and role; label DRAFT and never auto send.
  - [ ] If schema needs change obtain approval, preserve existing schedule API compatibility; no actual channel send.
- **Verification:**
  - [ ] npm test -- tests/adminContent.test.ts tests/apiRoutes.test.ts
  - [ ] npm run build
  - [ ] Manual: Verify fixtures never call Telegram send or publish.
- **Files likely touched:** `src/admin/telegramWebsite.ts`, `src/apiRoutes.ts`, `src/db.ts`, `tests/adminContent.test.ts`
- **Estimated scope:** M (3–5 files)

### T31 — Landing configuration preview
- [ ] Complete task.
- **Module:** [telegram-website](../SPEC-telegram-website.md)
- **Description:** Read-only localized landing content/config status and approved safe preview/draft export, no secret fields; preserve SEO and privacy/safety sections.
- **Dependencies:** T28, T30
- **Acceptance criteria:**
  - [ ] Read-only localized landing content/config status and approved safe preview/draft export, no secret fields; preserve SEO and privacy/safety sections.
  - [ ] Public pages diff unchanged by preview, escaped input; limited informational edit workflow only after storage/content approval.
- **Verification:**
  - [ ] npm test -- tests/adminContent.test.ts tests/landingPage.test.ts
  - [ ] npm run build
  - [ ] Manual: Compare EN/SI/TA SEO + required safety notices.
- **Files likely touched:** `src/admin/telegramWebsite.ts`, `src/landingPage.ts`, `src/apiRoutes.ts`, `tests/adminContent.test.ts`, `tests/landingPage.test.ts`
- **Estimated scope:** M (3–5 files)

### T32 — Versioned informational content publish (gated extension)
- [ ] Complete task.
- **Module:** [telegram-website](../SPEC-telegram-website.md)
- **Description:** Only after owner explicitly approves content schema/roles/fields, implement draft+preview+approve/version+rollback for allowlisted informational content; no arbitrary code/secret edits.
- **Dependencies:** T31, T09
- **Acceptance criteria:**
  - [ ] Only after owner explicitly approves content schema/roles/fields, implement draft+preview+approve/version+rollback for allowlisted informational content; no arbitrary code/secret edits.
  - [ ] Static fallback preserved; legal/safety notices cannot be hidden; negative and rollback fixtures. If owner declines, retain preview-only and record deferral.
- **Verification:**
  - [ ] npm test -- tests/adminContent.test.ts tests/landingPage.test.ts; npm run validate:migrations
  - [ ] npm run build
  - [ ] Manual: Owner reviews field allowlist, version and fallback.
- **Files likely touched:** `src/admin/telegramWebsite.ts`, `src/landingPage.ts`, `src/apiRoutes.ts`, `migrations/ (approved new file if needed)`, `tests/adminContent.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T32
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Verified system health and storage

### T33 — Service health sections
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** Expose bounded observed D1, Telegram and R2 status per service with timestamps, no configured=healthy and no paid heartbeat.
- **Dependencies:** T12, T29
- **Acceptance criteria:**
  - [ ] Expose bounded observed D1, Telegram and R2 status per service with timestamps, no configured=healthy and no paid heartbeat.
  - [ ] Independent failures render correct status, no secrets/raw errors. Legacy status endpoints remain compatible.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts tests/adminOverview.test.ts
  - [ ] npm run build
  - [ ] Manual: Fixture D1/R2/Telegram failure and unknown.
- **Files likely touched:** `src/admin/health.ts (new)`, `src/apiRoutes.ts`, `src/admin/overview.ts`, `tests/adminHealth.test.ts (new)`
- **Estimated scope:** M (3–5 files)

### T34 — R2 analytics view
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** Reuse partial scan continuation, receipts/log counts and storage metrics, no unnecessary full scan from overview; partial/unavailable explicitly labeled.
- **Dependencies:** T13, T33
- **Acceptance criteria:**
  - [ ] Reuse partial scan continuation, receipts/log counts and storage metrics, no unnecessary full scan from overview; partial/unavailable explicitly labeled.
  - [ ] Independent poll, timeout/backoff/no overlap; preserve source receipt privacy.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts tests/apiRoutes.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock partial continuation, hidden tab and timeouts.
- **Files likely touched:** `src/admin/health.ts`, `src/adminPage.ts`, `src/r2Storage.ts`, `src/apiRoutes.ts`, `tests/adminHealth.test.ts`
- **Estimated scope:** M (3–5 files)

### T35 — Operational alert acknowledgement
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** List actual alert severity/time safely and paginated; mark acknowledged atomically and audit authorized actor, repeat idempotent.
- **Dependencies:** T09, T33
- **Acceptance criteria:**
  - [ ] List actual alert severity/time safely and paginated; mark acknowledged atomically and audit authorized actor, repeat idempotent.
  - [ ] Failed list not green; no deletion and unauthorized ack denied.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Ack fixture including conflict/permission/error.
- **Files likely touched:** `src/admin/health.ts`, `src/db.ts`, `src/apiRoutes.ts`, `tests/adminHealth.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T35
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Incident recovery and accountability

### T36 — Notification queue observability and recovery
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** Read bounded failed/pending notification state; only approved operational retry action uses durable existing service, dedupes and checks updated preference.
- **Dependencies:** T24, T35
- **Acceptance criteria:**
  - [ ] Read bounded failed/pending notification state; only approved operational retry action uses durable existing service, dedupes and checks updated preference.
  - [ ] No mass/broadcast or promotional resend; status/outcome audit and error details sanitized.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts tests/adminSupport.test.ts
  - [ ] npm run build
  - [ ] Manual: Mock retry, opt-out and duplicate.
- **Files likely touched:** `src/admin/health.ts`, `src/apiRoutes.ts`, `src/db.ts`, `existing notification worker service (resolve before editing)`, `tests/adminHealth.test.ts`
- **Estimated scope:** M (3–5 files)

### T37 — Scheduled-job observation
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** Identify existing job result records; display observed last success/failure or unknown, not cron existence. If no records, add minimal sanitized tracking only after schema approval.
- **Dependencies:** T33
- **Acceptance criteria:**
  - [ ] Identify existing job result records; display observed last success/failure or unknown, not cron existence. If no records, add minimal sanitized tracking only after schema approval.
  - [ ] Preserve schedules and existing quota behavior; default no job execution from page.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts; npm run validate:migrations
  - [ ] npm run build
  - [ ] Manual: Simulate cron success/failure, confirm no external calls from GET.
- **Files likely touched:** `src/worker.ts`, `src/admin/health.ts`, `src/db.ts`, `migrations/ (if approved)`, `tests/adminHealth.test.ts`
- **Estimated scope:** M (3–5 files)

### T38 — Audit history and cleanup status
- [ ] Complete task.
- **Module:** [system-health](../SPEC-system-health.md)
- **Description:** Role-gated paginated read-only audit with safe actor/actions/time/outcome; unavailable explicit.
- **Dependencies:** T09, T34, T35
- **Acceptance criteria:**
  - [ ] Role-gated paginated read-only audit with safe actor/actions/time/outcome; unavailable explicit.
  - [ ] Existing cleanup status visible, destructive action stays guarded and retention-limited, no production cleanup/test.
- **Verification:**
  - [ ] npm test -- tests/adminHealth.test.ts tests/adminPermissions.test.ts
  - [ ] npm run build
  - [ ] Manual: Audit redaction and non-admin deny, local cleanup mock.
- **Files likely touched:** `src/admin/health.ts`, `src/admin/audit.ts`, `src/apiRoutes.ts`, `tests/adminHealth.test.ts`
- **Estimated scope:** M (3–5 files)

### Checkpoint after T38
- [ ] Focused tests and npm run check pass; npm run build succeeds.
- [ ] Fixture/manual checks complete; no regression, no sensitive data, owner reviews before next group.

## Cross-module acceptance and release readiness

### T39 — End-to-end browser/role regression
- [ ] Complete task.
- **Module:** [release](../SPEC-release.md)
- **Description:** All delivered modules and navigation pass fixture flows, 320/390/768/1280, keyboard/focus/contrast/reduced motion and no leak; public routes/locales/Bot/Mini App unchanged.
- **Dependencies:** T13, T15, T16, T19, T20, T24, T26, T28, T29, T30, T31, T34, T35, T36, T37, T38
- **Acceptance criteria:**
  - [ ] All delivered modules and navigation pass fixture flows, 320/390/768/1280, keyboard/focus/contrast/reduced motion and no leak; public routes/locales/Bot/Mini App unchanged.
  - [ ] If gated tasks 17/18/27/32 not approved, confirm actions are absent/disabled with tests and record deferrals, don't imply complete writes.
- **Verification:**
  - [ ] npm run check; npm run build; npm run brand:check
  - [ ] npm run build
  - [ ] Manual: Screenshot and role matrix with synthetic data; owner acceptance.
- **Files likely touched:** `tests/adminDesign.test.ts`, `tests/adminPermissions.test.ts`, `tests/adminIntegration.test.ts (new)`, `tests/landingPage.test.ts`
- **Estimated scope:** M (3–5 files)

### T40 — Operational validation and deployment runbook
- [ ] Complete task.
- **Module:** [release](../SPEC-release.md)
- **Description:** Full quality/build/audit/migration/dry-run and no secret diff, capture commands/results and performance baseline comparison. Document local/staging and schema/rollback plans.
- **Dependencies:** T39
- **Acceptance criteria:**
  - [ ] Full quality/build/audit/migration/dry-run and no secret diff, capture commands/results and performance baseline comparison. Document local/staging and schema/rollback plans.
  - [ ] Owner reviews staging isolation, provider/roles, migration readiness, all deferrals; production approval remains separate. No commit to main, deploy or remote migration during implementation verification.
- **Verification:**
  - [ ] npm run check; npm run build; npm run brand:check; npm run validate:migrations; npm run audit:deps; npm run deploy:cf:dry; bash -n deploy.sh
  - [ ] npm run build
  - [ ] Manual: Staging smoke only after environment approval; explicit release sign-off.
- **Files likely touched:** `docs/OPERATIONS.md`, `tasks/todo.md`, `SPEC.md`
- **Estimated scope:** M (3–5 files)

### Final checkpoint
- [ ] All non-deferred tasks accepted; explicitly approved deferrals and feature gates documented.
- [ ] Full suite, UI evidence, audit, migration validation, dry run, release notes and rollback plan reviewed.
- [ ] Authorized owner confirms readiness; production deploy/merge requires separate explicit approval.
