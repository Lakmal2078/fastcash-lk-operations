# Spec: Consistent reports, charts and protected exports

Module: **reports** | Dependencies: overview, transactions | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Operator can interpret financial records accurately, compare same period and export only authorized minimized data; existing performance reports display actual outcomes without misleading claims.

## Requirements
- Fix src/adminPage.ts summary and src/apiRoutes.ts summary so all-time approved KPI, submitted trend series, day row, approved net and exports each have explicitly labeled cohort/time basis. Use same metric functions in SSR/API, no independent floating calculations in browser.
- Request cohort: submitted amounts/counts by created_at, status as-of query; approved-record totals by request date unless reliable approval timestamp exists. Approval-day report only if timestamp is actually recorded and historically reliable; clearly label unsupported history. Pending/rejected not in approved net, net is not bank reconciliation or profit. All time versus selected range clear.
- Day filters Asia/Colombo using inclusive start/exclusive end UTC, exact cents from DB, decimal display, range 1–90; no duplicate/off-by-one bucket. Chart toggles Count vs LKR, table accessible, labels and legend consistent, include pending/approved/rejected breakdown where data exists.
- Existing ROI/performance and odds budget displays retain actual D1 metrics, sample size/date range and freshness; no guarantee/prediction or paid external refresh from reporting screen. Preserve quota caps/time base; distinguish incomplete/void/no sample from zero. Keep existing settlement override protected and auditable, no new override capability by default.
- CSV export only explicitly allowed role, selected filter bounds, max 5,000 rows per bounded export or lower verified capacity; omit PII/raw receipt links and secrets; escape formula-leading cells and quotes/newlines, explicit content type, no-store, audit metadata and requestId. For larger request show narrow-range guidance, no uncontrolled background job.
- Provide print-friendly/a11y table and loading/error states; no external analytics integrations.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Existing /api/admin/trends, /api/admin/r2-analytics, /api/admin/odds-budget response compatibility; proposed versioned report projection or adapter. New GET /api/admin/reports/transactions.csv?from=&to=&kind=&status= restricted export. Reuse shared period/money definitions from overview, src/db.ts, src/adminChart.ts, src/adminPage.ts, proposed src/admin/reports.ts.
- Fields include period timezone/timeBasis, totals in cents, counts, partial/stale status; old LKR fields remain for old callers until explicit migration.

## Success criteria
- Fixtures with approved, pending, rejected and fractional LKR records match KPI/chart/table/API/CSV under clearly matching filters; approval-cohort/UTC SL boundary cases verified. Zero not returned for failed query.
- Authorized export contains only allowlisted columns, formula-safe strings, bounded rows and audit; support/unauthed denied; no extra paid provider request triggered. Existing ROI display retains settled/void interpretation and explicit sample.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/apiRoutes.test.ts tests/db.test.ts
npm run build
~~~
Additional verification: new tests/adminReports.test.ts and chart snapshots; export content/security fixtures. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
