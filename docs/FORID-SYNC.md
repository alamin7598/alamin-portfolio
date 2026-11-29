# Bringing systems over from the owner's other project

The owner runs a second, larger business website (a Next.js app in its own repository,
`alaminbd7598/forid-ac-service`). Good **systems** from it are re-built here, in this project's own
structure (Vite + React, `api/*.ts`, `api/_lib/store.ts`, CLAUDE.md rules).

## Rules (from the owner, always)

- Only systems and ways of working come over: billing rules, settings layout, dashboard organisation,
  security and similar. **No content of that business** (texts, services, names, phone numbers, photos,
  brand) ever comes here. Everything is built with this site's own information.
- This site already does more than the other one in many places (multi-currency billing, packages,
  add-ons, payment plans, Meet/Zoom bookings, students). Keep those features; improve and organise
  them, never replace them with a smaller version.
- Every feature is explained to the owner first and needs a yes before work starts.
- One pull request per step. The owner reviews and merges; nothing is deployed by the agent.
- The other repository is read only: nothing is changed, committed or pushed there.

## How to bring over later updates

In any session with both repositories: "bring the new updates from the other project into the portfolio".
Then:

1. Read the last synced version below.
2. In the other repository, list what changed after it (`git log <commit>..origin/main`, its
   `PROJECT-REFERENCE.md` and `docs/AUDIT-TODO.md`).
3. Pick the system-level changes that fit this site; ask the owner about each one.
4. After the work is merged, add a row to the log below.

## Log

| Date | Other project's version (commit) | What came over | Pull request |
|---|---|---|---|
| 29 Nov 2026 | v0.86.0 (`6ab44c8`) | Audit + fixes using its billing rules: issued documents locked, safe payment removal, no gaps or lost numbers when a draft is deleted, public data trimmed, booking and sign-in hardening | #59 |
| 29 Nov 2026 | v0.86.0 (`6ab44c8`) | Invoice print languages (en, en+bn, bn, en+ar, ar), pay-in-advance items, payments on the invoice | #60 |
| 29 Nov 2026 | v0.86.0 (`6ab44c8`) | One Settings page with tabs; contact, logo and payment methods set once | #61 |
| 29 Nov 2026 | v0.86.0 (`6ab44c8`) | Modules (switch parts of the site off) and What's new with versions | #62 |
| 29 Nov 2026 | v0.86.0 (`6ab44c8`) | Its dashboard system: three languages (en/bn/ar, RTL), top-bar hover menus, bell, search, account page, collapsible sidebar, install app; Overview clock, prayer times, sun arc and weather; Settings regrouped with section chips; Integrations hub with WhatsApp Cloud API automation and tracking tags; Promotions (bar, pop-up, reviews display); Media showcase; Payments, Reports, Catalog with categories, Promo codes, Audit log; campaign landing pages | #64 |
| 30 Nov 2026 | v0.86.0 (`6ab44c8`) | Its admin grouping (business groups, ⚙ per group), Jobs and AMC systems, Store/catalog kinds, helpers → Team with pay, Settings with Users & roles / Audit / Design export layout, What's new with live stamp and public page, Pages manager; plus portfolio-only systems: Modules Store with presets, Tutoring (programs, fees, attendance, certificates), booking chooser | (phase 1 PR) |

## Planned next steps (agreed with the owner)

1. Done in the print-languages PR: English by default; English + Bangla (two lines), Bangla only,
   English + Arabic or Arabic, chosen in Billing settings, per client and per document; optional
   add-ons marked only until chosen; "Pay in advance" items with their own total; payments listed
   on the invoice.
2. One **Settings** button in the dashboard with tabs (profile and business, branding, billing and tax,
   terms, payments, reminders, languages, social links, SEO, integrations, security, backup), one
   source for contact details, logo and payment methods. Old menu entries lead to the new place.
3. Billing improvements from the other project's rules, keeping everything this site already does.
4. Booking and appointment improvements.
5. Organise the dashboard menu into groups (content, clients, money, settings).
