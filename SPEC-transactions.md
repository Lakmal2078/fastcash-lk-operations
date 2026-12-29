# Spec: Protected record review and receipts

Module: **transactions** | Dependencies: identity-security, overview | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Authorized operator can search existing transaction requests, view necessary private evidence, and perform only explicitly approved existing review transitions with a complete audit; no real fund transfer.

## Requirements
- Add Deposits/Withdrawals subviews with default PENDING, ALL/APPROVED/REJECTED filters, ID/user/player search with bounded query, date range and stable pagination; use getTransactionsFiltered in src/db.ts:1607–1648 (existing cap 25); keep bounded count and sort, display amounts in LKR and dates in SL timezone. Mask identifiers/phone and do not expose raw rows.
- Detail: transaction ID/type/state, request time, amount, payment method/status, existing fraud/review flags, authorized receipt proxy for deposit, history/audit; do not expose security codes, hash or bank credentials. Use transaction-bound receipt lookup; reject arbitrary object key and unauthorized receipt request.
- Verify safety preference lookup/required deposit checks before any new web review capability (T16); coordinate with users module and ensure legitimate withdrawals remain accessible. First release read-only; manual review actions gated until business owner confirms operator roles, method semantics, and staging tests. Reuse existing Bot state transitions and fraud checks; no independent SQL approval path. Identify exact existing Bot action module from imports before extraction.
- For approved scope only PENDING → APPROVED or REJECTED, confirmation displays record ID and unchanged amount, reason required on rejection, conflict if state changed since read. Unchanged amount/method/user, no auto-approval, no bulk mutation, no reopening or destructive deletion. Conditional update/audit consistency; compare-and-set / transaction arrangement compatible with D1 and existing idempotency; one winning review under concurrent Bot/web calls. Log outcome with unique verified actor.
- Do not create payment execution, external payout API, credits or balance manipulation. Existing workflow may notify user only after committed status and preference checks, deduplicate with durable delivery queue; display delivery separately. If safety restriction service unavailable, do not enable new restricted deposit acceptance; withdrawals not blocked merely due to exclusion.
- Receipt open via same-origin protected URL, no public caching, no raw storage keys or signed URLs in exported list; browser error state. Keep existing Telegram admin queue working.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Proposed GET /api/admin/transactions?kind=DEPOSIT|WITHDRAWAL&status=PENDING&limit=20&offset=0 (max 25, stable ordering); GET /api/admin/transactions/:kind/:id; transaction-scoped receipt GET; optional POST .../:id/review after explicit approval with action, reason, expected status/version, idempotency key. 409 on lost race, 401/403, 404, 400, 503 as common.
- Reuse db.getTransactionsFiltered and status helpers; evaluate existing authenticated receipt endpoint src/apiRoutes.ts:1617–1656 and cashier/bot modules; proposed src/admin/transactions.ts and view. Safe DTO only. New mutation route disabled until gates pass.

## Success criteria
- Lists show correct rows/status counts incl no matches; malicious filters rejected; anonymous/support cannot access details/receipts. Object/key mismatch denied.
- After separately approved write enablement, same transaction cannot be approved twice across web+bot; stale request yields 409; authorized reject persists reason, actor, timestamp and safe notification state; invalid/non-PENDING denied. No production transfers.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/db.test.ts tests/adminAuth.test.ts tests/apiRoutes.test.ts
npm run lint
~~~
Additional verification: new tests/adminTransactions.test.ts; local D1 fixtures for state race and receipt boundaries, mocked R2/Telegram. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
