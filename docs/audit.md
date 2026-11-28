# Vizora activation audit

Static repo audit. **Working** means UI and backing code exist. Deployment, existing logins/data, live writes, 375px behavior and timing are **unverified**.

## Feature inventory

| Feature | Status | Repo finding |
| --- | --- | --- |
| Auth | Missing | [README](../README.md) documents unprotected admin routes. The [data layer](../lib/supabase/data.ts) uses the service role for a configured or first vendor. |
| Onboarding | Missing | Home opens the legacy builder. No checklist. Static demo has hard-coded counts and notes. |
| Product creation | Working | Add SKU supports name, SKU and optional images/details. Price, product URL and bulk product entry are missing. |
| Selections | Working | Create a collaborative session from products directly or start from a saved catalogue. No salesperson introduction field. |
| Share link | Partial | Collaborative link offers QR, copy and WhatsApp. URL generation falls back to localhost when the app URL is unset. |
| Customer compare | Partial | Up to three products with image, material and finish. Selecting the first item opens the modal immediately. |
| Customer shortlist, comment, return | Partial | Same URL restores shared shortlist and notes. Failed writes look successful. Compare choices reset. |
| Customer share | Partial | Collaborative Share depends on native sharing. Legacy has a copy fallback. |
| Customer quote/contact | Partial | WhatsApp when a vendor phone exists. Otherwise the collaborative contact button is **broken** (no action). Quote requests are missing. |
| Dashboard | Partial | Sessions list has search, status, activity counts and last opened. It lacks sent date, shortlisted product detail and comment text. |
| Analytics | Partial | Both links record activity. Dashboard replays shortlist/discussed toggles newest-first, so the oldest can win. |
| Billing | Missing | No application billing, checkout or payment flow found. |
| Mobile | Partial | Public routes require no customer login and use responsive layouts. Usability at 375px is unverified. |

## First shared link

**Sign-up is unavailable.** On a configured installation with an empty vendor:

1. From **/**, click **Join the first 10 vendors → Products → Add SKU**. Enter unique **SKU** and **Product name**. Optionally **Upload product images** and pick a file. Click **Create SKU**. Repeat as needed.
2. Click **Sessions → Create session**. Keep **Project name** (“Showroom follow-up”, minimum two characters). **Customer** and **Start from catalog** are optional. Select at least one product (featured items start selected).
3. Click **Generate session → Copy link**, paste and send. Alternatives are **Share on WhatsApp** or QR. The recipient opens `/session/<share_token>`.

In the legacy builder, **Items → product → Share → Create link → Copy link** saves a catalogue (required title is prefilled) and yields a read-only link. Both builders stall on zero products. The session picker has no add action. Missing Supabase setup or migrations can block creation. An unset app URL defaults to localhost.

## Recorded customer events

- **Collaborative** — [event route](../app/api/session/%5Bid%5D/events/route.ts) writes `session_events`: `session_opened`, `product_viewed` (viewport), `product_shortlisted` and `discussed` (on/off), `compare_opened` (also emitted on compare changes/toggles), and `note_added`. Repeat opens with the same browser-local key create `revisit`. Rows include timestamps, metadata and optional product IDs. Opens update `sessions.open_count` and `last_opened_at`, including staff previews.
- **Legacy** — [tracker](../components/session/session-tracker.tsx) writes opens and elapsed-time heartbeats to `catalog_session_visits` and updates `catalog_sessions` counters and timestamps. Elapsed time can include background time.
- Delivery, share, contact and quote requests have no write path. Creation time is separate from sending.

## Ranked friction

1. No self-serve account or vendor isolation. Repo schema disables RLS and admin handlers use service-role access.
2. The main CTA sends users to a legacy editor that creates the wrong kind of link.
3. The empty picker strands users. Product entry requires a separate SKU form and upload can fail after product creation.
4. Customer sharing has no fallback, and optimistic notes and shortlists can silently disappear on return.
5. Setup can block creation or yield a localhost URL even after link generation succeeds.

## Proposed Stage 2

- **P0 demo and entry** — Add an interactive, labelled sample route in `app/demo/` and link from `app/page.tsx`. Keep sample interactions out of live events. Confirm any external auth and scope salesperson routes/data to the authenticated vendor through `app/`, `lib/supabase/` and additive `supabase/migrations/`.
- **P0 product and selection** — Simplify `components/products/`, `components/sessions/session-create-workspace.tsx`, and product/session routes and schemas. Add inline image + name, optional price/link, customer name, optional note, checklist and share. Keep existing SKUs and links. Assess bulk upload after single-product entry.
- **P0 customer** — Update `components/session/` and `app/session/[id]/page.tsx` for 375px, comparison, copy fallback and confirmed saves. Time signup to sharing and verify partner access and return in separate browsers.
- **P1 follow-up and locale** — Update `sessions-dashboard.tsx`, `collaborative-session-view.tsx`, `vendor-settings.tsx`, event schema and data layer. Reuse existing events, add only missing signals, and leave sent date empty without confirmation. Add USD display, international phone input and locale/time-zone formatting.
