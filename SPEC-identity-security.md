# Spec: Individual identity, RBAC and audit

Module: **identity-security** | Dependencies: design-system | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Authorized humans act under verifiable unique identity; unauthorized sessions never access data or execute writes; service credentials are not misattributed to a human.

## Requirements
- Inventory every protected route method, including /api/tips/settle, /api/setup-webhook, /api/cleanup/logs, receipt aliases, /panel, /api/admin/* and any other non-admin-prefixed protected route. Build explicit permission registry; deny unmapped new routes. Protect API/HTML direct URL, not just navigation.
- Preferred individual sign-in: approved managed identity provider with server-side verification (e.g. Cloudflare Access if available). Choose after readiness review; validate issuer/audience/signature/expiry/subject against provider configuration, not arbitrary headers. Avoid storing user passwords in D1. Record stable verified subject and enable/disable/role mapping; bootstrap administrators out-of-band. Existing signed 2h cookie/header auth remains for verified legacy needs during transition but shared actor is service-only, not a person. Do not accidentally remove bot admin role compatibility or grant service credentials new rights.
- Extend existing role mapping vocabulary; proposed web permissions: super_admin: all explicit permissions; operator: overview, transaction read/manual review after approval, minimized user read, health read, reports read; support: overview own queues, ticket read/reply/close, minimized user read; export, sensitive receipt detail, content publishing, overrides, cleanup and role management separately granted, default deny. Verify precise matrix before implementing. Support has no receipt, payment, financial mutation or bulk export permission by default.
- Cookie HttpOnly, Secure over HTTPS, SameSite Strict, expiry <= existing 2h unless review, server-verifiable identity + revocation/role change checks. Explicit browser Origin allowlist and per-session CSRF on unsafe methods (including login/logout, exempt only separately authenticated machine flow), bounded inputs, persistent rate limit, IP controls. Do not persist credentials in localStorage, URL, HTML, or logs.
- Audit immutable-by-application append-only entries: verified actor ID/type, action, target type/id, timestamp UTC, request ID, status transition, reason, outcome; no raw PII or tokens. Reuse existing logAdminAction when compatible; propose migration only after approval. Record failed privileged attempts safely, page/filter audit read-only. Mask bank/phone/account fields, never show withdrawal secret code or hash, no raw env UI.
- Safe rollout: additive verification in staging, inventory existing clients and explicit compatibility sunset; disable privileged human writes until individual mapping ready. Test revoked sessions and role changes. Rollback must preserve deny-on-failure; never leave a broad secret fallback for privileged human actions.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Provide central requireAdminPermission(request, env, permission) returning verified principal or denial; use it throughout new module endpoints and progressively wrap current routes. Expose only safe current-principal metadata to shell. Existing shared-secret routes keep reviewed legacy compatibility until retirement.
- Security headers: no-store, noindex, frame-ancestors none, DENY, nonce CSP; no CSP broadening. New audit DTO allowlist; actor identity never supplied by caller. Files: src/adminSession.ts, src/apiRoutes.ts, src/bot/accessControl.ts, proposed src/admin/authorization.ts, audit repository and a reviewed migration if needed.

## Success criteria
- Auth tests reject missing, expired, revoked, forged, wrong role, invalid Origin/CSRF and nonallowlisted requests; direct URL/receipt tests prove same policy; no sensitive fields in login/errors/exports.
- Admin role change takes effect server-side; individual actor ID logged, machine actions explicitly service actors. No real identity configuration or migration until owner approves provider and matrix.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/adminAuth.test.ts tests/apiRoutes.test.ts
npm run validate:migrations
npm run lint
~~~
Additional verification: local mock provider and new tests/adminPermissions.test.ts, audit fixtures; test all sensitive methods. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
