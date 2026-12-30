# Implementation plan — Complete Admin Upgrade

**State:** Review draft based on approved Complete Admin Upgrade scope (2026-12-29). No application changes. Main baseline: 14ea6f124f113303f42772c461e901e9e2e5b5af. Source audit only; authenticated live UI, DB and actual tests not run. Review this plan/specs before beginning. Main push/merge triggers production deployment per docs/OPERATIONS.md.

## Overview
Unify the existing Fast X Cash admin console with landing brand, fix trust/data-integrity gaps, then deliver properly authorized operational views using existing Cloudflare Worker, D1, R2 and Bot logic. See [common specification](../SPEC.md), [capability map](../CAPABILITY-MAP.md) and separate module specs. Canonical task list: [todo.md](todo.md). Each task is small, ordered and verifiable. Do not create duplicate issue tracker items unless requested.

## Architecture decisions
1. Keep SSR TypeScript templates and Worker runtime; extract admin shell/section handlers incrementally. Use existing brandIdentity.json and shared CSS token generator, brand logo and native UI. No framework swap.
2. Preserve existing public routes and legacy admin API shape while introducing typed section contracts. Separate read views from mutation services; reject unverified actions. Server validates role and object permission on all paths, not just hidden UI.
3. Individual verified actor and centralized authorizer first; shared secret service compatibility only after inventory; no privileged human action until provider and role matrix accepted. Existing session/security headers and webhook protection retained.
4. D1 is canonical for transaction records, support threads, alerts and audit; integer cents, clearly named cohorts, Asia/Colombo day boundaries; UTC stored timestamps and UTC quota month. Do not duplicate approval logic or call net cash movement profit.
5. Independent section state & bounded queries; no false green/zero on exceptions, no overlapping polls or new paid provider usage. R2 private receipts remain record/permission scoped.
6. Responsible-use constraints preserved; safety preference read-only, restriction failures explicit, no automatic payments, no marketing automation or bypass. New content drafts/publishing, financial review, export, provider and migrations gated separately.
7. Use new module specs as interface contracts; evolve via reviewed deviations. Existing D1 schema stays unless review demonstrates additive change necessary; name migrations after verifying current sequence.

## Dependency graph

~~~mermaid
flowchart TD
  D[Design system] --> I[Identity and security]
  I --> O[Overview]
  O --> T[Transaction records]
  I --> T
  T --> U[Users]
  I --> S[Support]
  O --> R[Reports]
  T --> R
  I --> W[Telegram and website]
  O --> H[System health]
  S --> H
  U --> X[Release]
  R --> X
  W --> X
  H --> X
~~~

## Ordered task index (40 tasks)
| Phase | Task IDs | Module(s) |
|---|---|---|
| Foundation & design | T01, T02, T03 | design-system |
| Navigation & component consistency | T04, T05 | design-system |
| Identity and authorization foundation | T06, T07, T08 | identity-security |
| Audit & sensitive data | T09, T10 | identity-security |
| Reliable overview data | T11, T12, T13 | overview |
| Transaction records and evidence | T14, T15 | transactions |
| Guarded review and safety integrity | T16, T17, T18 | transactions |
| User lookup and responsible-use visibility | T19, T20 | users |
| Support case handling | T21, T22, T23 | support |
| Support delivery & reports foundations | T24, T25, T26 | support, reports |
| Reports access and branded Telegram tools | T27, T28, T29 | reports, telegram-website |
| Service drafts and site preview | T30, T31, T32 | telegram-website |
| Verified system health and storage | T33, T34, T35 | system-health |
| Incident recovery and accountability | T36, T37, T38 | system-health |
| Cross-module acceptance and release readiness | T39, T40 | release |

The checkbox detail, exact verification commands, estimates, checkpoint tests and dependencies are in [tasks/todo.md](todo.md). Every phase ends in a human review checkpoint; no task is complete solely because the UI renders. Dependencies are minimum gates; shared-file changes must be serialized. Gated tasks can be explicitly deferred without blocking safe read-only functionality, but deferred capability must not be called complete.

## Verification and milestones
- P0: T01–T13 establish brand, verified auth/permission, audit and accurate state; T16 resolves the restriction integrity blocker before any new manual review controls. Stop on any auth/data failure before enabling privileged features.
- Operations: T14–T24 deliver transaction reads/receipts, deposit safety guard validation, user safety and support inbox/replies; transaction writes explicitly gated after restriction verification.
- Reporting/content: T25–T32 reconcile charts/reports, export role gate, profile/health, drafts and limited content preview with separately approved publish extension.
- Health/release: T33–T40 verified states/recovery/audit, full quality + local and approved staging. Checkpoint after every 2–3 tasks, then owner review.
- Run npm run check, npm run build, npm run brand:check, npm run validate:migrations, npm run audit:deps, npm run deploy:cf:dry and bash -n deploy.sh for final readiness; no deploy commands with remote side effects. npm run dev is Node preview only; exercise Worker integration via mocked/local bindings first.

## Risk register
| Risk | Impact | Mitigation / gate |
|---|---|---|
| Authorization regression or fallback privilege escalation | Critical | Explicit method-level permission map, verified roles, cookie origin/CSRF, negative route tests; keep privileged writes off until individual identity validated. |
| Duplicate manual review across Bot+web | Critical | Single shared transition service + conditional pending check, idempotency, audit/notification; owner approval for manual review. |
| Misleading amounts/UTC, or false zero on failure | Critical | Canonical cents + period semantics, status-specific metrics, section state tests incl midnight; no settlement claims. |
| Restriction missing/failure collapsed to allow | Critical | Trace deposit guards; deny new restricted submissions on unavailable required checks, preserve withdrawals. No admin bypass. |
| Public leakage of receipts or config | Critical | Record-bound R2 access, masked DTO, privacy/role/CSRF tests; no raw env in markup or CSV. |
| Ticket status and notification divergence | High | Explicit state contract, atomic/recoverable persistence, preference-aware durable queue; distinct delivery state. |
| SSR UI regressions / CSP tightened incorrectly | High | Preserve routes/IDs while refactor; baseline visual and nonce tests; no new dependencies without review. |
| Worker/R2 load or paid Odds quota exhausted | High | Bounded query/poll/scan, independent requests, no paid read view calls, existing quota tests. |
| Unreviewed content publish or job | High | Draft-only by default, field allowlist & preview with approval; never publish automatically in this scope. |
| Accidental deployment / migration | Critical | Work on feature branch, draft PR review, only dry-run validation; main merge/remote changes separate approval; additive schema and rollback compatibility. |

## Sequence and coordination
Serial: shared tokens/shell, authorizer/session and data contract, schema migrations, conditional review service, canonical financial metrics, D1/logging changes on same file. After foundations, support and Telegram UI, reports and user views may proceed independently if section/API contract agreed and shared file edits coordinated. Never let separate implementations create competing money/role/notification paths. Independent-focused tests can run in parallel; do not run simultaneous remote writes.

## Open questions / explicit gates
- O1 T06: select verified identity provider + role matrix and legacy machine credential retirement; staging environment and operator list.
- O2 T09/17/18: review required audit/state migration and manual review authority; read-only is default until granted. No payment execution or auto-review.
- O3 T25: confirm approval time basis/availability, date ranges and accounting labels; export retention and role authorization (T27).
- O4 T30–32: confirm service-only draft publishing policy and allowed informational content fields; any future scheduler requires separate design approval.
- O5 T39–40: approve staged validation with synthetic data, release/rollback and separate production deploy decision; confirm any deferred scope. Full admin translations not assumed, public three locales retained.

## Completion
Owner reviews specifications and this checklist; approved implementation then works task by task. All unapproved gated capabilities remain read-only, absent, or draft-only and are tracked as deferrals. No production environment checked during planning.