# Spec: Ticket inbox and consistent two-way support

Module: **support** | Dependencies: identity-security | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Support operator can find, reply, assign, close or reopen tickets with correctly persisted thread, status and delivery state.

## Requirements
- Inbox OPEN/PENDING/CLOSED, category GENERAL/DEPOSIT/WITHDRAWAL/ACCOUNT/SAFETY, search ticket ID/subject, pagination and updated sort; separate counts, assignment and timestamps; priority if approved schema exists or add only after migration approval. Empty ≠ unavailable.
- Thread: chronological messages with sender/time, accessible safe text, private attachments if existing safe storage mapping allows; never fetch arbitrary URLs. Show support replies and history; participant fields minimized; search results only role-authorized.
- Existing web PATCH first updateSupportTicket then addSupportTicketMessage sets PENDING, potentially overriding CLOSED/OPEN. Define one operation: reply-only default PENDING (waiting for user); explicit close with reply ends CLOSED; explicit reopen ends OPEN; user reply behavior follow existing contract. Atomic or safely recoverable message+state+audit operation, verify actual persisted final state. Do not silently swallow DB/notification error. Prevent duplicate/replayed replies; assignment references verified admins and respects permitted role.
- Reuse preference-aware notifyUserOfSupportReply behavior in src/bot/supportSystem.ts without ctx dependency by extracting service if needed; honor notify_support, use notification_deliveries retry, separate 'saved', 'delivery queued', 'sent', 'opted out', 'failed'. No direct push on test. Preserve Telegram user tickets and safety category access.
- Provide detail action dialogs and validation, server checks on status/reply length bound <=4000, attachment policies; conflict refresh not overwrite simultaneous reply/state. Avoid rendering unescaped content, no raw HTML/Markdown from subjects/messages.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- Existing GET/PATCH /api/admin/tickets kept compatible; validate status enum instead of cast, bound request body and pagination. Proposed GET /api/admin/tickets/:id, POST .../:id/replies with message, explicit nextStatus, expected state/version, request key; PATCH assignment/status after permission checks. 404/409 for missing/stale.
- Existing db.getSupportTicketById/getSupportTicketMessages/addSupportTicketMessage/setSupportTicketStatus, src/bot/supportSystem.ts; proposed shared service and src/admin/support.ts. Audit actor, ticket/ref, outcome without message content.

## Success criteria
- Inbox and thread render trusted role-specific data; status transition and reply persisted consistently for CLOSE+reply and reopen, duplicate retries do not duplicate messages. API invalid enum or oversized body returns 400/413.
- Delivery status verified for mock send success, opt-out, throttled/failure retry. Telegram and web observe same thread/final status. Anonymous/non-support actor denied unless explicit grant.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/apiRoutes.test.ts tests/db.test.ts tests/adminAuth.test.ts
npm run lint
~~~
Additional verification: new tests/adminSupport.test.ts; local persisted thread state and mocked notification outcomes. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
