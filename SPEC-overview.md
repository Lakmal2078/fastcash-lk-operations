# Spec: Reliable overview, date ranges and data state

Module: **overview** | Dependencies: design-system, identity-security | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Operator sees trustworthy summary, actionable pending counts and actual freshness without diagnosing false zeros or false healthy states.

## Requirements
- Header display verified operator, selected time range, last successful update, explicit sign out; current health summary from system-health-compatible status contract based on observed checks. Unknown never equals healthy.
- KPIs: total users, new users, approved deposit/withdrawal amounts/counts, pending deposit/withdrawal counts, approved-record net; separate tickets/alerts and scoped permissions. Use same underlying data across SSR and refresh. Pending items link to filtered module when available.
- Default 7-day calendar range, 7/14/30 and custom 1–90; date labels Asia/Colombo. All-time counters individually labeled, 7-day KPIs aligned to filters; today calculated by Sri Lanka calendar day. UTC timestamps stored; half-open start/end. Current 'today' UTC metrics must be corrected with tests.
- Separate data queries: don't load R2 scan, detailed ROI report and duplicate aggregates every overview render. Bound timeouts, each section independently ready/empty/unavailable; failed DB query returns unavailable, retain last-good timestamp only when actual previously successful data exists; no invented zero.
- Independent status and polling client with visibility pause, abort/sequence fencing, no overlapping requests, backoff and stop on 401/403. Error and retry controls, no automatic paid external calls. Partial R2 counts clearly marked.
- Existing /api/admin/dashboard and /api/admin/r2-analytics consumers retained until new overview contracts verified; avoid duplicates from getOperationsDashboard calling stats/trends again. Update system health badge dynamically, no unconditional System Live.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Proposed GET /api/admin/overview?days=7: bounded period, timezone, generatedAt, per-section state/data/error code, period and scope metadata; permitted summaries only. Existing /api/admin/dashboard and /api/admin/status shape preserved while clients migrate. Share period/money definitions with reports (reports depends on overview, not vice versa).
- Files src/apiRoutes.ts, src/db.ts, src/adminPage.ts, proposed src/admin/overview.ts and period utility; use UTC instants and test conversion. Do not claim historical approval timestamp where unavailable.

## Success criteria
- Exact fixture counts and genuine zeros; failed D1/Telegram/R2 independently render unavailable, last-known stale timestamp not rewritten. 18:29Z vs 18:30Z SL day-boundary tests; filter/refresh have same totals and labels.
- Expired auth stops requests, user can sign in again; rapid filter and hidden tab do not overlap or display stale response under new filter. Overview load issues no odds refresh and no unnecessary full R2 scan.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/apiRoutes.test.ts tests/db.test.ts
npm run typecheck
~~~
Additional verification: new tests/adminOverview.test.ts; mocked failures, time, browser polling and screen widths. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
