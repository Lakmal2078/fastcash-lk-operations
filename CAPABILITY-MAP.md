# Capability map — Complete Admin Upgrade

Scope approved in the conversation on 2026-12-29. Source review baseline: [14ea6f124f11](https://github.com/Lakmal2078/fastcash-lk-operations/commit/14ea6f124f113303f42772c461e901e9e2e5b5af). Each stable ID below maps to its root-level specification. Approval applies to scope and the proposed roadmap, not to a deployment, new identity provider, schema change, or unreviewed financial mutation.

| Module ID | Responsibility | Depends on |
|---|---|---|
| design-system | Shared brand tokens, accessible admin shell, login, navigation and UI primitives | — |
| identity-security | Individual web admin identity, session/permission guards, auditable actions, sensitive data policy | design-system |
| overview | Reliable KPI/status states, actionable overview and date filters | design-system, identity-security |
| transactions | Filtered deposit/withdrawal review, protected receipts and guarded manual status actions | identity-security, overview |
| users | Search and user detail, minimized history, read-only safety controls and restriction integrity | identity-security, transactions |
| support | Ticket inbox, threads, assignments, correct transitions and preference-aware delivery | identity-security |
| reports | Consistent financial and existing performance reporting, protected exports | overview, transactions |
| telegram-website | Existing bot/website controls, profile assets, safe service drafts and approved content edits | identity-security, design-system |
| system-health | D1/R2/Telegram/queue/job status, alerts, safe recovery, audit viewer | identity-security, overview, support |
| release | Cross-module regression, preview, operational handoff and explicit release gate | all preceding modules |

Build order: design-system → identity-security → overview → transactions → users; support can follow identity-security independently; reports after transactions; telegram-website after identity-security; system-health after support and overview; release last. The overview reads summaries from existing services and must not depend on new report pages, preventing dependency cycles.

## Specification index
- [design-system](SPEC-design-system.md)
- [identity-security](SPEC-identity-security.md)
- [overview](SPEC-overview.md)
- [transactions](SPEC-transactions.md)
- [users](SPEC-users.md)
- [support](SPEC-support.md)
- [reports](SPEC-reports.md)
- [telegram-website](SPEC-telegram-website.md)
- [system-health](SPEC-system-health.md)
- [release](SPEC-release.md)

Read [common specification](SPEC.md), then the module, then [implementation plan](tasks/plan.md) and [task checklist](tasks/todo.md). Plan and specifications are review drafts; no runtime code has been changed.