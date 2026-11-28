# Vizora Stage 2a cutover verification

The two-vendor and browser checks use synthetic fixture records in a disposable local Supabase project. The real-database restore is a separate cutover gate.

## 1. Route and handler scoping

The admin session resolves a Supabase Auth user to `vendors.owner_user_id`. Admin writes derive the vendor from that lookup. RLS and grants independently restrict direct Data API access. The matrix covers application route handlers, storefront pages, and the two Supabase interfaces that could bypass the application server.

| Method and route | Scope enforced by code |
| --- | --- |
| `GET /products`, `/settings`, `/catalog`, `/catalog/create-catalog`, `/catalog/layouts`, `/sessions`, `/sessions/create` | The admin shell requires a verified Auth user and its vendor. Client reads use the scoped APIs below. |
| `GET /api/bootstrap`, `GET /api/products`, `GET /api/catalogs`, `GET /api/vendor` | Reads use authenticated vendor ID for products, images, options, categories, catalogue records and legacy sessions. The vendor record itself is selected by verified owner. |
| `PUT /api/vendor` | Updates the authenticated vendor row. The request schema accepts profile fields. |
| `POST /api/categories` | Category lookup, count and insert use the authenticated vendor. |
| `POST /api/products`, `PUT /api/products/[id]` | Validate ownership of existing product, category, linked products and image references. Product and option writes use the authenticated vendor. |
| `POST /api/products/reorder` | Validates the entire product list before updating positions by vendor ID and product ID. |
| `POST /api/products/[id]/ai-enrich` | Looks up the product and image inside the authenticated vendor's data. Passes the verified IDs and service credential to the Edge Function. |
| `POST /api/uploads/product-image` | Checks product ownership before upload. Uses the vendor and product path prefix and vendor-scoped image rows. |
| `POST /api/uploads/catalog-asset` | Uses the authenticated vendor path prefix. A logo updates that vendor's row. Asset kind is limited to letters, digits and hyphens. |
| `POST /api/catalogs` | Validates product IDs and any existing catalogue ID against the authenticated vendor. |
| `POST /api/catalog-sessions` | Requires an owned catalogue and writes the legacy share row under the authenticated vendor. |
| `GET /api/sessions` | Queries sessions, session products and events with the authenticated vendor ID. |
| `POST /api/sessions` | Validates catalogue and product IDs against the same vendor before inserting the selection and its product rows. |
| `PATCH /api/sessions/[id]`, `POST /api/sessions/[id]` | Validates ownership before changing status or duplicating. Duplication reads products for the original vendor and session pair. |
| `GET /session/[id]` | Public bearer route. Resolves a collaborative share token or legacy read-only catalogue UUID, then uses the resolved vendor and selection to fetch products and media. The collaborative database ID alone does not resolve. |
| `POST /api/session/[id]/events` | Public collaborative token. Product IDs and comparison IDs must belong to the selected vendor and session. Appends allowed events and updates open counters for that selection. |
| `POST /api/session/[id]/track` | Public legacy catalogue UUID. A heartbeat requires a visit attached to the same vendor and session. |
| `GET /`, `GET /login` | Public landing and authentication UI. Neither loads vendor records. |
| `POST /auth/session`, `GET /auth/callback` | Password or PKCE authenticates through Supabase. Provisioning uses the verified Auth user ID. The password form and logout enforce trusted origin. |
| Supabase Data API `/rest/v1/*` | The migration revokes direct app-table grants for `anon` and `authenticated` and adds restrictive RLS policies. |
| Supabase Storage `/storage/v1/object/*` | Both Vizora buckets are private. Restrictive object policy excludes `anon` and `authenticated`. The app signs only scoped paths. Signed URLs are bearer credentials. |
| Supabase `POST /functions/v1/product-image-ai` | The handler requires the configured service-role Bearer credential. It verifies the vendor/product/image tuple and vendor path prefix, then scopes metadata and image writes by the vendor. |

## 2. Logged-out pre-migration links at 375 px

Browser result pending. The fixture data includes both a collaborative token and a read-only catalogue UUID. Before applying the migration, the image was uploaded to Supabase Storage and its old public URL returned HTTP 200.

## 3. Sign-in before legacy binding

A confirmed unlinked user gets a new workspace and does not gain ownership of the legacy one. The binding script then hits the unique `owner_user_id` constraint if a second vendor already uses that Auth ID. The [cutover runbook](stage-2a-cutover.md#recover-an-operator-who-signed-in-before-binding) documents how to verify the provisional workspace is empty and atomically detach it before binding the intended legacy owner. A populated provisional workspace needs an agreed owner and a separate recovery plan.

## 4. Share-token entropy, rate limiting and revocation

| Link type | Generation and effective entropy |
| --- | --- |
| New collaborative selection | Full UUID v4 from `crypto.randomUUID()`, serialized as 32 hex characters. 122 random bits. |
| Existing 20-character collaborative token | The prior code kept the first 20 hex characters of a UUID v4. That UUID path supplies 74 random bits after the version and variant bits. The prior code also had a timestamp plus `Math.random()` fallback. Which path produced real historical tokens is **unverified**. |
| Legacy read-only catalogue | PostgreSQL `gen_random_uuid()`. The full UUID v4 is the bearer credential and has 122 random bits. |

The repo has no request rate limiter on share-page lookup, collaborative events or legacy tracking. Hosted gateway and CDN controls are **unverified**. There is no token rotation, expiry or revocation handler. Archive changes the admin status. Public lookup does not filter on that status. Generated media signatures last one hour and can be reused by anyone holding the URL during that window.

## 5. AI Edge Function

The application authenticates the vendor before forwarding authenticated product and image IDs. The Edge handler itself compares the Authorization header with its configured service-role credential and checks the vendor/product/image combination in the database. It only downloads from the verified image path under that vendor prefix. Metadata and cutout writes retain the vendor scope. The Edge Function trusts its service-role caller to select the vendor, so that credential is part of the trust boundary.

Hosted Edge deployment, gateway, secret configuration and live OpenAI calls are **unverified**.

## 6. Rehearsal on the restored real database

**Unverified.** Supabase denied the project metadata request for the supplied `SchoolUp-sales` project reference `behsiisljgkguvfwsebw`. The connected account listed `Stage` and `Stage-New`, with no branch on `Stage-New` matching the supplied restore. No snapshot, schema introspection, migration, owner binding, Storage migration or browser checks ran against the supplied project. The local fixture transcript is evidence for the code and migration paths only. A connection with access to the isolated restore, or an accessible backup plus its Storage fixtures, is needed for the real-data rehearsal.
