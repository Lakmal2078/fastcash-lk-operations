# Specification — Fast X Cash Complete Admin Upgrade

**Status:** Review draft; scope approved 2026-12-29; implementation/release not approved by this document.
**Repository:** Lakmal2078/fastcash-lk-operations, main baseline 14ea6f124f113303f42772c461e901e9e2e5b5af.
**Goal:** A brand-consistent, reliable, privacy-preserving web operations console that reuses existing Telegram/D1/R2 workflows, rather than a second independent financial system.

## Objectives and users

- Public visitors see the established landing page; logged-out operators see only a branded login.
- Super admins administer permissions and audit sensitive actions; operators review assigned transaction records; support staff handle tickets with minimal necessary data.
- The console distinguishes verified data, stale data, empty data and outages; operators can navigate to records and correct errors safely.
- Preserve localized landing pages (/ /si/ /ta/), /admin and /panel aliases, public SEO, Telegram bot commands, privacy, existing quota protections, and responsible-use protections.
- No automatic money transfers, bypass of restrictions, new betting mechanics, promotional targeting, or direct secret editor. The admin tracks existing records and manages authorized, safety-conscious operations.

## Evidence and current gaps (static inspection)

| Finding | Evidence (baseline paths/lines) | Priority / target |
|---|---|---|
| Theme drift | src/brandIdentity.json; src/landingPage.ts:735–758; src/adminPage.ts:75–105,210–229,696+ | P1 / design-system |
| Oversized template and hard-coded chart colors | src/adminPage.ts (~1939 lines); src/adminChart.ts:135–254 | P2 / design-system |
| False healthy/zero displays | src/apiRoutes.ts:1437–1464,1477–1479; src/adminPage.ts:642,1336–1355 | P0 / overview |
| Submitted vs approved financial net mismatch | src/adminPage.ts:155–158,164–181,686–691; src/apiRoutes.ts:1284–1305; src/db.ts:1023–1129 | P0 / reports |
| Reporting day boundaries use UTC | src/db.ts:765–805,1023–1129 | P1 / overview, reports |
| Individual admin identity absent in shared-secret HTTP gate | src/adminSession.ts:32–57; src/apiRoutes.ts:132–158,199–214,1536–1548; Telegram existing roles src/bot/accessControl.ts | P0 / identity-security |
| No web transaction queue UI; existing filtered reads | src/db.ts:1607–1648; src/bot/adminCommands.ts:66–74; src/apiRoutes.ts protected routes | P1 / transactions |
| Support counts only; status/reply mismatch and notification missing in web flow | src/adminPage.ts:1326–1345; src/apiRoutes.ts:1509–1555; src/db.ts:1666–1707; src/bot/supportSystem.ts:174–217 | P0 / support |
| Draft-only scheduling explicitly acknowledged by backend | src/apiRoutes.ts:1558–1614; src/db.ts:1132–1148 | P2 / telegram-website |
| Unmasked payment details embedded in authenticated HTML | src/apiRoutes.ts:1486–1493; src/adminPage.ts:1288–1323 | P1 / identity-security |
| R2 polling couples independent queries; data freshness incomplete | src/apiRoutes.ts:1274–1311; src/adminPage.ts:1485–1678 | P1 / overview/system-health |
| Restriction lookup collapses DB exception to missing preferences | src/db.ts:1299–1329 | P0 candidate: verify every submission guard before enabling new transaction review; distinguish missing record from lookup error, never open on unavailable safety data. Avoid blocking withdrawals solely for self-exclusion. |

P0 = integrity/security release blocker; P1 = necessary operational delivery; P2 = polish/optional gated extension. No production database, authenticated live page, build or test was run during planning. Verify exact behavior with fixtures before altering it.

## Stack and verified commands
Existing TypeScript 6.0.3 (package range ^), Cloudflare Worker + Wrangler 4.157.0, D1 SQLite, R2, grammY ^1.48.0, Vitest ^5.0.5, ESLint ^9.39.5, esbuild ^0.28.2. Retain lockfile, Node 22/24 CI, server-rendered HTML/SVG and lightweight nonce scripts. Do not assume newer dependencies are necessary.

From package.json and README:
~~~sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm test -- tests/adminAuth.test.ts
npm test -- tests/apiRoutes.test.ts tests/db.test.ts tests/landingPage.test.ts
npm run build
npm run brand:check
npm run validate:migrations
npm run audit:deps
npm run deploy:cf:dry
bash -n deploy.sh
~~~
Node dev is a preview; validate Worker behavior using local/mocked bindings as well. Dry-run bundles without deploying; never run remote migrations, secret provisioning or production deploy as a test.

## Project structure and style
- src/worker.ts, src/index.ts: preserve routing/runtime compatibility.
- src/apiRoutes.ts: delegate new section handlers behind central gates; avoid another monolith.
- src/adminPage.ts, src/adminChart.ts, src/landingPage.ts, src/brandIdentity.json, src/pageShell.ts: shared brand foundations and thin render orchestrators.
- Proposed src/admin/ modules: shell/styles, typed view models, per-section views/handlers, centralized request/error/permission utilities. Existing public render function signatures stay stable until caller migration.
- src/db.ts, src/cashier.ts, src/bot/: existing business/state logic; extract shared services only when needed, do not fork Telegram behavior.
- migrations/: numbered forward-only SQL; inspect current latest migration before proposing a new number.
- tests/: separate Vitest suites; new file names in module specs/tasks are proposals, not claimed existing files.
- docs/OPERATIONS.md: future runbook updates. tasks/todo.md: canonical work checklist.

Existing style example (from src/pageShell.ts; use shared helper rather than interpolating untrusted text):
~~~ts
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
~~~
Use typed DTOs, parameterized SQL, explicit errors and finite integer cents at storage/service boundaries; never serialize raw rows or env. HTML escaping is not URL/script escaping: validate schemes, never interpolate untrusted script strings. Keep nonce-based handlers and no inline event attributes.

## Shared contracts
- Server principal is verified identity + roles/permissions, or restricted service actor, never caller-supplied admin ID; no roles trusted from browser. Every route and protected object checks permission.
- JSON: {ok:true,data:...} for new APIs; {ok:false,error:{code,message},requestId} for new errors. Preserve existing response shapes for old consumers until migrated. 401 unauthenticated, 403 forbidden, 400 invalid, 404 missing, 409 stale/conflict, 429 limited, 503 unavailable. Non-sensitive error message only.
- Section state: ready (includes true zero/empty), loading, stale (last successful timestamp), unavailable (no data), forbidden/session expired. No zero or green fallback on query failure.
- Filters: allowlisted enums, bounded date range (default 7 calendar days, 1–90), stable ordering/cursor or validated page/limit (default 20, maximum 50 or existing service lower cap); explicit timezone Asia/Colombo and half-open date boundaries; keep API quota month UTC.
- Money: integer cents in service/DB, two decimals LKR at display/export; submitted amount, approved-record amount, pending amount, rejected amount explicitly named. Net approved-record amount = approved deposits minus approved withdrawals; never label request counts or estimated values as settled cash or bank balance.
- Mutations: verify input, authorization, expected state/version, bounded body, CSRF for browser cookie, explicit user confirmation for risky actions; idempotency/concurrent conflict behavior; audit actor/reason/UTC timestamp/reference/outcome; no sensitive payloads in logs. Durable notification retry when existing preference permits. Expose separate delivery result rather than falsely claiming action failed/succeeded.
- UX: desktop 1280+, tablet 768, phone 320–430 CSS pixels; no viewport horizontal overflow (table may scroll within accessible region), keyboard navigation, visible focus, semantic landmarks, reduced motion, status text plus color, live feedback only when needed. Aim WCAG AA contrast; verify with tooling. Keep content language English initially for web admin, font/format support for SI/TA; public localization unchanged. Full admin translations optional after terminology review.

## Test strategy and Definition of Done
1. Unit: tokens, dates, cents, statuses, permissions, safe DTO/escaping; policy and negative cases, timezone boundaries.
2. Route integration: existing mock D1 plus local migrated DB where DB concurrency and transactions matter, mock Telegram/R2 and quota provider; anonymous/role/CSRF/error/empty outcomes.
3. Browser: local fixture-only checks at 320, 390, 768, 1280 px; login/logout, keyboard, table filters, receipts and errors; visually compare against existing landing on all locales; no real funds/customer records.
4. Regression: existing test suite, build, lint, migrations, brand, dry-run, CI quality. New security/integrity branches must have both permitted and denied/conflict tests. No arbitrary global coverage percentage imposed without baseline.
5. Performance: capture baseline shell latency/HTML bytes and D1 queries; new section fetches only needed data, no overlapping polls, bounded/paged results, no new paid external requests from opening dashboards. Use representative fixtures; proposed budget no >10% regression on comparable initial render without explanation. Verify in staging before release.

## Boundaries
**Always:** use branch + reviewed PR; update tests and docs; fail closed; maintain private storage, noindex/no-store, CSP and IP allowlist; preserve opt-outs, self-exclusion, cooling-off and deposits limits; no user-facing promises of wins/returns; data minimization.
**Ask first:** identity provider selection and migration, DB changes/retention/index policy, role matrix changes, enabling any new financial writes or scheduler, dependencies, CI changes, public content edits, rollout/remote migration. Proposed defaults are not implemented/approved.
**Never:** push/merge main or deploy without explicit approval; destructive migrations; expose credentials/bank details/withdrawal security codes; send real Telegram notifications during tests; create unrestricted admin bypass; re-enable or override user self-exclusion, age confirmation, deposit limits or opt-outs on behalf of users; automate transfers or edits to amounts; bypass Odds API caps.

## Open decisions before affected tasks
- Confirm per-person identity provider availability (preferred: properly verified managed identity, e.g. existing Cloudflare Access if configured; validate official integration at implementation); fallback: approved verified identity method, not a shared secret as human identity.
- Confirm role grants and any existing service consumers of secret-based routes, safe transition, staging domain/data and acceptance for financial writes.
- Confirm reporting business date semantics (propose transaction creation date for request cohort, actual approval timestamp for approved activity only if recorded reliably; otherwise label as approved records by request date and avoid calling it settlement).
- Confirm retention/export authorization, allowed service announcement audience, content publishing workflow and whether full SI/TA admin translations are wanted.
- Operational review against applicable licensing, local compliance and data-protection requirements is a separate human approval; no legal compliance claim.

Module specs: [CAPABILITY-MAP.md](CAPABILITY-MAP.md). All implementation gated on review.