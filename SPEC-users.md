# Spec: User records and responsible-use safeguards

Module: **users** | Dependencies: identity-security, transactions | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Authorized admins can look up existing accounts and safety state with minimal data, without overriding responsible-use protections.

## Requirements
- Search by exact Telegram user ID or normalized username; bounded filters and paginated stable ordering, no unrestricted dump. Display necessary ID (masked where possible), created date, language, existing account state and safety-relevant indicators.
- Detail: basic profile, transaction summary/history via permitted transaction DTO, support presence only with permission, consent flags, age/terms confirmation timestamp, self-exclusion, cooling-off, personal deposit limit and notification preferences. These are not age verification certification; show unknown/unavailable appropriately.
- Self-exclusion/cooling-off/deposit-limit/consent are read-only in admin first release. Never lift/shorten exclusion, raise limits, toggle opt-ins or age-confirm on behalf of a user. Provide link/instructions to existing authorized support flow; withdrawals and support remain accessible where appropriate.
- Review the transaction module's prerequisite T16 audit of existing safety guards src/db.ts:1299–1329 and all deposit entry points. DB error must be separate from missing prefs; conservative failure of new deposit submissions when required restriction/limit checks cannot be performed. Preserve preferences through partial update; add tests for active restrictions, expired cooling-off, opted-out notification, limit error and withdrawals unaffected. Do not change existing financial limit meaning without owner approval.
- No sensitive security codes, bank fields, raw chat, mass contact list or profile marketing segmentation. Role-minimized DTO, audit sensitive access and paging. Do not implement delete/export of all user data without retention approval.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Proposed GET /api/admin/users?q=&limit=20&cursor=..., GET /api/admin/users/:id; limited safe summary. Reuse getUser, getSafetyPreferences, getUserHistory/transaction service with auth projection. Files src/db.ts, src/bot/safetyPanel.ts, existing deposit submission guard(s), proposed src/admin/users.ts; new test fixtures.
- Do not add safety mutation endpoint except separately reviewed existing user-initiated pathways.

## Success criteria
- Permission-specific records and history; sensitive values absent from response/markup; fixtures show current and unavailable states. Missing record != failed query.
- Self-exclusion and active cooling-off remain enforced consistently for existing deposit entry points; access to legitimate withdrawals/support not blocked solely for exclusion. No opt-out bypass or new privileged override.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/db.test.ts tests/adminAuth.test.ts
npm run typecheck
~~~
Additional verification: new tests/adminUsers.test.ts and safety guard tests on local fixtures. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
