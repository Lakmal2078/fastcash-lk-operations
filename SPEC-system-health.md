# Spec: Service health, storage, queue recovery and audit

Module: **system-health** | Dependencies: identity-security, overview, support | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Ops can see verified service states and safely investigate incidents and failed delivery without exposing data or repeatedly executing sensitive actions.

## Requirements
- Status cards for D1, R2, Telegram/webhook, scheduled jobs, notification queue, existing Odds budget/monitor. Use checks/cached observations with timestamps, timeouts, per-service healthy/degraded/down/unknown; configuration presence is not proof of connectivity. Do not claim cron ran without recorded run result.
- Keep R2 analytics receipts/log counts/size and continuation completeness; partial scans marked, cap scan/resume frequency; no full R2 scan on every KPI update. Retry/backoff, pause hidden tabs; no storage object dumps or public receipts.
- Operational alerts list actual severity, safe message, created/reference timestamp, acknowledgement actor/time; ack only allowed roles with conditional/idempotent update and audit; no generic green if alert fetch fails.
- Failed notification queue view uses existing durable queue; display category/reference/time/retry count/safe error; retry only permitted operational notifications through existing retry mechanism, respect current notification preference and dedupe, bounded batches. Do not resend promotional messages or bypass exclusions. Monitor pending broadcast jobs as status only; no new mass publishing.
- Scheduler health: store minimal sanitized run result/last success only if no existing reliable record; forward-only migration after approval; use existing Worker cron triggers unchanged unless explicitly reviewed. Existing cleanup status visible; destructive cleanup remains super_admin explicit confirmation and existing retention limits; don't run remotely during planning/testing.
- Audit viewer with filters actor/action/time/target/outcome, pagination and redacted data; no destructive edit/delete from UI. Warn operator when audit unavailable.
- Existing Odds quota tiers preserved: dashboard/status reads cache D1 only, do not use manual refresh as heartbeat; permission and quota gates remain enforced for existing actions.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Existing /api/admin/status, /api/admin/r2-analytics, /api/admin/telegram-health, /api/cleanup/logs/status, /api/admin/odds-budget. Proposed /api/admin/health/sections, /api/admin/alerts, /api/admin/alerts/:id/ack, /api/admin/notifications, /api/admin/notifications/:id/retry (or existing queue service adaptation), /api/admin/audit. Permission-specific DTO and bounded pages; sanitize error descriptions.
- Reuse src/r2Storage.ts, src/db.ts getOperationalQueueCounts, getRecentAdminActions, notification queue helpers; src/worker.ts observed run tracking only as approved; proposed src/admin/health.ts.

## Success criteria
- Simulate unavailable D1/Telegram/R2; states and timestamps correct; partial continuation not labeled final; polling doesn't duplicate scans or trigger paid requests.
- Ack and retry are authorized, idempotent and audit-backed; stale/failed updates show error, opted-out notification is not sent. Audit UI never leaks financial secrets or personal messages.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/apiRoutes.test.ts tests/adminAuth.test.ts tests/db.test.ts
npm run deploy:cf:dry
~~~
Additional verification: new tests/adminHealth.test.ts and queue fixtures; local-only checks with mocked R2/Telegram. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
