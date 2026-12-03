# Workspace performance and offline audit

## Performance findings

| Area | Finding and change |
| --- | --- |
| Workspace shell | The sidebar requested full product, catalogue and session datasets for three counts and the showroom identity. It now requests counts and a signed logo through a small, authenticated endpoint. The workspace layout still renders with the business name while that request runs. |
| Customer sessions | The sessions endpoint started its own full bootstrap, including catalogue rows, legacy sessions and logo signing, before requesting sessions, associations and events. It now omits the unrelated reads and runs the remaining product and session work in parallel. It groups associations and events by session once. |
| Products and catalogue | Product-page requests used to wait for categories even when they had no surface filter. Independent reads now run concurrently. Product details reuse a matching list result, and the review tab skips its unused metrics request. |
| Shared customer selection | Category lookup and private image signing now run in parallel. |
| Rendering and bundles | The authenticated layout stays server-rendered. The root layout no longer loads the Query provider for marketing, login or shared customer routes. The existing design viewport and PDF download modules already split their heavy code. Workspace navigation has a shared skeleton while page content streams. |
| Images | The marketing hero already uses Next Image with preload. Workspace grids use lazy-loading for private, expiring Supabase images. The implementation keeps signed assets on their existing delivery path. |
| Authentication | The existing render-scoped vendor check already deduplicates layout and page checks within one server render. API requests still validate the Supabase user and look up the vendor. Proxy refreshes on a missing access cookie when a refresh token is present. |

### Browser measurements

Matched Webpack production builds of the original commit and working tree, using Chromium at 1440 × 900 and a local Supabase HTTP fixture with 90 ms of delay per request. Each run used a fresh browser context. The initial timing ended when the first customer-session row was visible. Repeat timing covered Projects → Customer Sessions in the same tab. The table shows the median of three runs.

| Metric | Original | Updated | Target |
| --- | ---: | ---: | ---: |
| Initial session row visible | 1,080 ms | 1,094 ms | < 3,000 ms |
| Repeat navigation | 153 ms | 136 ms | < 1,000 ms |
| LCP | 708 ms | 264 ms | < 2,500 ms |
| CLS | 0 | 0 | < 0.1 |
| INP | Unmeasured | Unmeasured | < 200 ms |
| Browser API requests on initial sessions load | 2 | 2 | Eliminate avoidable duplicates |
| Upstream Supabase requests through browser network idle | 21 | 16 | Eliminate avoidable duplicates |
| JavaScript transferred before browser network idle | 244,309 bytes | 247,880 bytes | — |

The fixture shows a 24% reduction in upstream requests. The median time until the first session row was visible was roughly flat, with substantial variation among three samples. The fixture uses one session and empty product tables. Live production timing, realistic catalogue volume, mobile profiles and field INP remain unmeasured. The reported 10–15 second load time was supplied by the user.

## Offline reads and writes

- The authenticated workspace creates one TanStack Query client per server-verified vendor. Browser queries use cancellable requests to the existing Supabase-backed APIs. Cached GET requests send the expected workspace ID, which the server compares with the vendor resolved from the session.
- A native IndexedDB persister stores selected workspace reads by vendor ID. Selected queries use a 60-second stale time, 30-minute retention and one retry for transient errors while online. Other queries default to five-minute garbage collection. Expired persisted entries are pruned at restoration. A full logout or account switch starts a new authenticated workspace context.
- IndexedDB also stores an explicit archive/reopen queue, separate from query snapshots. The queue replays in an open authenticated workspace after reconnect, with exponential retry for network errors, HTTP 429 and server errors. Failed operations remain visible and can be retried or dismissed. Conflicts and missing records require refreshing and reviewing the latest state.
- Each queued status update captures the row’s `updated_at` timestamp. The server compares that version in the same vendor-filtered update. If a previous attempt already reached the desired state, replay succeeds without a second write. If the version differs and the desired state differs, the server returns a conflict and keeps the current row.
- The Next.js client router retains dynamic page segments for 60 seconds. Warm in-tab navigation can use those segments and cached queries. Cold offline launch, offline hard refresh, routes whose segments have expired, and uncached images or filters require a connection. Other writes and uploads remain online workflows.

## Route and authorization inventory

| Class | Routes and enforcement |
| --- | --- |
| Public | Marketing, demo, robots and sitemap, static assets, and shared customer selections at `/session/[id]`. Public session endpoints use their existing token-scoped flow. `/studio-test` is development-only. |
| Authentication | `/login`, `/auth/session` and `/auth/callback`. Valid signed-in users visiting the plain login screen go to the sanitized destination. Confirmation notices remain available. |
| Authenticated workspace | `/dashboard`, `/products`, `/catalogue`, `/catalog`, `/sessions`, `/projects`, `/design-studio`, and `/settings`. Next.js 16 Proxy handles early redirects, origin checks and cookie refresh. The server layout verifies the account. |
| Owner-view restrictions | `/settings` and `/catalog/create-catalog` retain their existing sales-view redirects. Owner and Sales are workspace views selectable by the same authenticated owner. There is no separate admin route or admin authentication tier in the inspected application. |
| Account-specific data | Workspace APIs continue to resolve the user and vendor on the server. Service-role calls stay server-side and explicitly scope queries to that vendor. No database migrations, RLS policies or client credentials changed. |

Supabase’s SSR guide describes cookie refresh through a server Proxy. The existing Vizora login, callback and logout already share a server-managed HTTP-only cookie format. This change extends that integration without migrating active sessions to a second cookie format. [Supabase SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs)

## Change inventory

- Created `app/(workspace)/loading.tsx`, `app/api/workspace/navigation/route.ts`, `components/app/session-sync.tsx`, `lib/workspace-storage.ts`, and this audit.
- Updated `app/(workspace)/layout.tsx`, `app/layout.tsx`, `app/login/page.tsx`, `components/app/query-provider.tsx`, `components/app/workspace-frame.tsx`, `components/catalogue/catalogue-workspace.tsx`, `components/sessions/sessions-dashboard.tsx`, `lib/catalogue/service.ts`, `lib/client-api.ts`, `lib/queries.ts`, `lib/schemas/session.ts`, `lib/supabase/auth.ts`, `lib/supabase/data.ts`, `next.config.ts`, `proxy.ts`, `package.json`, and `package-lock.json`. No files removed.
- Added `@tanstack/react-query-persist-client` 5.100.14 and its transitive persistence core. IndexedDB uses the browser API. TanStack Query was already installed.

## Validation results

| Check | Result |
| --- | --- |
| Production build | Passed with the default Turbopack build. Both original and updated Webpack builds also passed for the controlled browser comparison. |
| Type checking | Passed. |
| ESLint | No errors. Two existing unused-variable warnings remain in the marketing page. |
| Catalogue unit suite | 9 tests passed. |
| Browser authentication fixture | Passed public-route, guest redirect with destination, API authorization, untrusted-origin rejection, session refresh and rotated-cookie, and signed-in login redirect checks. |
| Browser offline fixture | Passed offline revisit from Projects to Customer Sessions, offline record read and archive, reconnect after an injected server failure, idempotent replay, stale-version conflict, persisted query inspection, and queued reopen after closing the tab. |
| Browser account isolation fixture | Passed logout, opening a different account in the same browser context, and rejecting an API request for the previous workspace. |

The browser fixture exercises Next.js and the Supabase SDK over HTTP. Live Supabase authentication, database policy behavior and production-scale load remain outside the measured validation.
