# Spec: Regression, staging and production readiness

Module: **release** | Dependencies: all prior modules | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Deliver a tested, reviewable upgrade without accidentally activating production deploy, migrations or messages.

## Requirements
- Capture baseline route and visual screenshots with mock/local data before changes, preserve /admin, /panel, landing /si/ /ta/, privacy/robots/sitemap/public assets, Bot/Mini App and API compatibility.
- Verify focused tests then complete lint, typecheck, tests, build, migrations, brand check, dependency audit, dry-run, shell check. Test all state transitions/permissions on local migrated D1, mock R2/Telegram/provider; no live data/secrets or paid requests.
- Responsive checks 320/390/768/1280, keyboard/focus/reduced motion, contrast, no clipping; check login, sidebar, all sections and empty/error/stale/unauthorized states. Compare landing parity to before.
- Deploy preview/staging only after environment owner approves isolated bindings/dummy data; use existing project workflow, not invented commands. Request explicit separate approval before remote migrations, secret/provisioning changes, merging to main or production rollout. Main push/merge triggers deployment according to docs/OPERATIONS.md.
- Migration plan: additive forward-only, verify backup/recovery rehearsal and old-code compatibility, inspect latest migration, no rollback destructive SQL. Rollback code to compatible previous version only via approved procedure; do not disable RBAC just to recover. Document feature gates for privileged actions and provider-safe rollback.
- Update operations runbook with role provisioning, expiry, support/health flows, incident escalation, data retention, release checklist; communicate limitations, tests and signoffs. Review local safety and data-protection/licensing obligations with owner before enabling features.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Existing docs/OPERATIONS.md, tests/landingPage.test.ts, tests/adminAuth.test.ts, tests/apiRoutes.test.ts, tests/db.test.ts; proposed focused new tests under tests/. CI config changes separately approved. No production config mutations in this spec.

## Success criteria
- All specified tests and new negative cases green, responsive and locale evidence reviewed; no secrets in tracked diff; CI status verified; approved preview uses synthetic data. Any failed gate blocks launch.
- Owner approves migration/provider/role/export/content/write changes as applicable and explicitly approves deployment. Record rollback plan and monitor service health for release; no production action as part of planning.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm run check
npm run build
npm run brand:check
npm run validate:migrations
npm run audit:deps
npm run deploy:cf:dry
bash -n deploy.sh
~~~
Additional verification: smoke checklist on fixtures then approved staging; release sign-off separate. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
