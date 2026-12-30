# Spec: Shared brand, login and console shell

Module: **design-system** | Dependencies: None (login uses existing guard until identity-security). | Status: Review draft. [Map](CAPABILITY-MAP.md) · [Common specification](SPEC.md) · [Tasks](tasks/todo.md).

## Objective
Operator can identify the same Fast X Cash brand in login and admin without importing marketing content; navigate all authorized areas on desktop and mobile.

## Requirements
- Use existing src/brandIdentity.json exact primary palette: background #050914, surface #101D2C, surfaceAlt #17283B, lime #7CFF2B, blue #28B5FF, white #FFFFFF, muted #A7B6CA, positive #16A34A, negative #DC2626, pending #EAB308. Add semantic tokens for border/focus/error/spacing/radius and chart colors; contrast-check status text on every surface.
- Existing landing uses --surface #111F34 and --surface-2 #0A1526 and --gold as lime. Preserve landing overrides where required for pixel parity; avoid unrelated landing changes. Create a shared token serializer; no separate admin color palette or hard-coded headings/inline accent colors.
- Brand logo from existing assets, shared font stack with Sinhala/Tamil fallback, numeric tabular alignment; compact 14–16px body, 20–26px section titles. Match theme-color/favicon. The login uses the same tokens, visible field label, error and focus; no stats or secret in URL.
- Responsive admin shell: desktop sidebar, compact topbar with active breadcrumb/identity and sign out, mobile menu before content; accessible current page, close on Escape, restore focus, scrollable table wrappers. Overview, Transactions, Users, Support, Reports, Telegram & Website, Health, Security/Settings. Only permission-available links; do not publish broken links until sections exist. Retain /admin and /panel, existing query links and anchor compatibility.
- Component patterns: card, KPI, table, badge, buttons, input/filter, confirmation, empty/error/stale, notification, pagination. Prefer native HTML form/links plus nonce client script; preserve native submit/back. No decorative marketing hero, conversion nudges or stock imagery.
- Split old template gradually; migrate one section at a time and keep existing interactions/IDs or update tests atomically. Use consistent chart semantics and status labels; never hide failures via CSS.

## Tech stack, project structure and interface contract
Inherit current Worker/TypeScript/D1/R2 stack, common code style and three-tier boundaries from SPEC.md. New paths here are proposed, not existing files.
- API contracts unchanged in this module. Propose src/admin/brandStyles.ts, src/admin/shell.ts, src/admin/components.ts and existing src/adminPage.ts, src/adminChart.ts, src/landingPage.ts. Token helpers must be pure and rendering side effects absent.
- Chart table alternative and accessible title/legend; status color never solely conveys data. CSP nonce and noinline event attrs; no new external scripts or unsafe style relaxation.

## Success criteria
- Login and dashboard share exact brand tokens; public three locales still render. At 320/390/768/1280 widths, navigation reachable, no body horizontal overflow, all controls keyboard-usable, 44px primary tap targets where possible.
- Existing R2, tickets count, charts, bot photo, odds quota/status, channel controls still reachable during migration. Screenshot/golden review with synthetic fixtures, not production personal data.

## Testing strategy and commands
Run from repository root after npm ci in a safe local environment:
~~~sh
npm test -- tests/landingPage.test.ts tests/adminAuth.test.ts
npm run brand:check
npm run build
~~~
Additional verification: visual comparison, keyboard, contrast, reduced motion; new tests/adminDesign.test.ts. Run common full quality gates at checkpoints. No production deployment or data during testing.

## Boundaries and open decisions
Follow SPEC.md Always/Ask first/Never. Any new schema, dependency, provider, permissions, finance mutation, publishing or environment change requires explicit review before implementation. Record any deviation in the specification and task checklist; this is planning only.
