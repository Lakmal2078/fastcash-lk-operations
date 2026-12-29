# Spec: Bot controls, site content and service drafts

Module: **telegram-website** | Dependencies: identity-security, design-system | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Authorized admin can inspect existing integrations, manage branded assets and prepare bounded service announcements/content safely; changes never silently publish.

## Requirements
- Preserve BotFather Setup Kit (640×360 photo upload/reset/download/preview and description/about/privacy copy), public routes/cache behavior, file signature/size/mime checks, protected image mutation and audit. Show preview/upload progress/retry and reset confirmation; only verified authorized admin.
- Telegram webhook/health views: display last verified status and configured/not configured without exposing webhook secret/token; existing setup action is sensitive, require explicit role and confirmation, safe request limits. Existing channel-growth analytics may be retained read-only if appropriate; no new acquisition/promotional targeting or incentive workflow.
- Existing /api/admin/schedule returns DRAFT and worker does not publish rows. Make real draft management list/edit/cancel for safe service/operational announcements; server validates bounded body, timezone input, allowed locale, safe links and authorship. Preserve draft-only behavior and label clearly. No automatic public/channel send unless separately approved delivery policy, provider/consent review, UTC scheduler, claim/idempotency, retry and preview gates. No paid sports API calls through editor.
- Landing Page management: preview current public text, safe contact/config availability, privacy/terms links, localized content metadata; no secret writing. Propose small allowlisted editable informational fields, locale-specific draft + preview + approval/version + rollback, only after storage/migration and public content ownership review. Preserve canonical/hreflang/SEO, 18+ notices, privacy and responsible-use links; no ability to hide them or inject scripts. Keep brand identity updates reviewed in source control. Until content store approved, present read-only diagnostics and draft export for review.
- Payment methods config status only, masked/permission-limited; changes via existing approved secret management outside browser. No raw values or marketing automation. Do not edit Telegram commands or cron semantics just for UI theme.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Reuse /api/admin/bot/description-photo (POST/DELETE), /bot-description-640x360.jpg, /api/admin/telegram-health, /api/setup-webhook, /api/admin/channel-growth and /api/admin/schedule. Proposed GET/PATCH schedule drafts and preview routes behind permission; publishing explicitly separate from draft. Validate supported locale (si/en/ta), schedule instant and service content; no arbitrary URL scheme.
- Files src/apiRoutes.ts, src/db.ts, src/adminPage.ts, src/landingPage.ts, src/worker.ts only if separately approved scheduler, proposed src/admin/telegramWebsite.ts. Versioned content is optional migration; keep localized landing render fallback static.

## Success criteria
- Authorized image preview/upload/reset regression and invalid image deny; webhook status unknown/read-only on failure; no secrets in response.
- Draft operations return DRAFT and never trigger send or publish. Locale content preview escaped and required safety/legal text always present; public page unchanged until explicit approved publication. User confirmation required for any new publishing infrastructure.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/adminAuth.test.ts tests/apiRoutes.test.ts tests/landingPage.test.ts
npm run brand:check
~~~
Additional verification: new tests/adminContent.test.ts; local mock R2 and Telegram, locale preview fixtures. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
