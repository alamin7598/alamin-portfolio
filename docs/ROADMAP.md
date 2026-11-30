# Roadmap: the master platform

Agreed with the owner on 29 Nov 2026. This site is the owner's portfolio **and** a master platform: every feature
is a module (shared/features.ts) that can be switched on or off, so a site for another person — a scholar, a
teacher, a service business, a shop — is made by choosing modules and exporting them (Settings → Design export).
Nothing from the owner's other project's business content is ever copied here; only systems.

## Phase 1 (done, live as 0.6.0)
- Modules Store: modules → required (🔒) and optional (☑) parts, `needs`, presets (Scholar, Teacher, Service
  business, Online shop, Everything), identity (person / organisation) that sets the wording.
- Dashboard menu by business (option B): Dashboard (Overview, Calendar) · Tutoring · Services & Clients ·
  Portfolio · Store · Money · Marketing · Team · Settings; collapsible groups, ⚙ per business group.
- Journeys: Leads → Clients ("Make client"), Enquiries → Students ("Enroll student").
- Tutoring: Enquiries, Programs & Seminars (free / paid batches and webinars, enrolment window, seats,
  public page, Meet / Zoom link, reminders), Class bookings, Class schedule, Students, Attendance,
  Plans & courses, Fees & packages (receipts through billing), Student reviews.
- Services & Clients: Leads, Service bookings, Clients, Quotations, Active jobs, Invoices, Receipts,
  Renewals, AMC plans, Client reviews. Catalog with service / physical / digital kinds; tutoring plans and
  session types shown read-only.
- Team: members, assignments, pay & payouts (costs in Reports), "My team" on the website (off at first).
- Booking split on the website: Tutoring / Service chooser (Tutoring first).
- Website: hover menus for language and theme, header (5 links, buttons), phone bar, footer (5 links),
  colours / gradient / theme, home sections and order, two hero buttons, editable legal pages,
  maintenance mode, AI agents settings.
- Versioning like the other project: public /whats-new, footer badge, timeline by day with live stamp.
- Pages manager; blog and media categories by business.
- Settings: Control Center (setup progress, quick switches, health) + groups Workspace · Website ·
  My Work · Money · Connections · Admin; Notifications settings.

## Phase 2 (built in 0.7.0, waiting for the owner's review)
- Store: shop pages, cart, orders, delivery, secure downloads for digital products, store settings.
- Knowledge: books, lectures & talks, events & speaking, Q&A.
- Community work: campaigns (iftar, qurbani, winter clothes, relief), donations with a separate zakat
  fund, donor list, volunteers, impact reports, home page section.
- Certificates for programs. Design export (master prompt from the chosen modules).

## Phase 3 (built in 0.7.0, waiting for the owner's review)
- Users & roles, staff logins, student portal, online payment gateway, online courses, website assistant,
  Google Calendar, newsletter.

## How phases 2 and 3 plug in
- Every new module and part starts switched off on a site whose module list was saved before 0.7.0 (`LATER_IDS`,
  `FEATURES_VERSION` in shared/features.ts); the owner turns them on in the Modules Store.
- Areas: api/_lib/<area> (admin actions by prefix, public actions on /api/blog via api/_lib/modulesApi.ts) and
  src/admin/<area>/module.tsx (pages and Settings sections). No new file under api/.
- Online payment: api/_lib/gateway.ts (SSLCommerz, Stripe), always next to the manual methods and Bangla QR.
