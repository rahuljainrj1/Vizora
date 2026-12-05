# Selection-to-estimate reconciliation

## Customer and Sales workflow

A customer can save a product to the shortlist and then choose Selected, Undecided, Confirmed, Alternative, or Excluded. The existing discussion action supplies the Discussed state until the customer records an explicit decision. Removing a product from the shortlist clears its explicit decision and marks it Excluded in Sales. A future shortlist add starts a new decision.

Open **Sessions** and choose a customer session. **Customer selections** groups shared products by category and provides filters for confirmed, alternative, undecided and estimate inclusion. Sales can view original customer notes and save an internal note or an unresolved question for each product. Clear the question to resolve it. The original notes and activity are retained. An open question blocks automatic estimate inclusion even when the customer explicitly confirmed the product.

**Create Estimate** and **Create New Draft** prefill confirmed products without unresolved questions. Existing drafts preserve the lines previously saved. Save worksheet edits, then choose **Review estimate changes** to compare the latest selection state with the estimate’s starting point. The review identifies new and removed selections, changed decisions, unresolved choices, missing confirmed items and stale lines. Use **Add or replace**, **Remove stale item**, **Keep in estimate**, or **Exclude from this estimate**, then **Apply estimate changes** to save the chosen actions as a batch. Excluding an unresolved product removes any current lines for that product from the estimate. Undecided products can stay outside the estimate without an action. The review also spots changes since an item was last reconciled, including a return to the original decision. The history retains the applied actions.

Adding or replacing a product captures the current library snapshot and requires a valid finish, SKU, and unit price. The library has no price field, so pricing is entered in the worksheet currency. New lines start with quantity one and unit Each. Replacing a stale or alternative line keeps its position and stores the previous line in reconciliation history. Keeping a line preserves its SKU, snapshot, quantity, and price.

## Database and API

Apply `supabase/migrations/20261204174038_selection_estimate_reconciliation.sql` after the estimate worksheet migration.

- `session_events` adds a `product_decision` event. The existing shortlist and discussion events remain the source of customer state. Notes continue to use `note_added`.
- `session_products` stores the private Sales note and unresolved question. Public session queries project customer-only fields. Sales note writes check the saved note version to prevent overwriting another salesperson’s edits.
- `sessions.selection_version` advances for selection events and session product changes. Selection events store the assigned version for deterministic replay. Reconciliation locks the session and estimate rows in that order and verifies both versions.
- `estimates.selection_baseline` captures selection state at draft creation and `selection_resolutions` records which decisions were explicitly handled for that estimate. Drafts created before this migration reconstruct their baseline from retained session membership and events at the estimate timestamp.
- `estimate_reconciliations` records the exact request, before and after line snapshots, estimate version and time. The service-only RPC commits the worksheet, totals, resolutions and audit row in one transaction. Identical requests with the same estimate and request UUID can be retried after losing a response. Reusing a UUID with a different request returns a conflict.

Sales endpoints use Vizora’s existing vendor session authorization.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/sessions/:id/selections` | Current customer state, notes and inclusion in the latest estimate revision |
| `PUT /api/sessions/:id/selections` | Save private Sales notes and open questions |
| `GET /api/sessions/:id/estimates/:estimateId/reconcile` | Read the versioned review and latest 25 reconciliation records |
| `POST /api/sessions/:id/estimates/:estimateId/reconcile` | Apply the chosen actions using the reviewed versions |

The customer shortlist tracks products by product ID. Sales chooses the billable variant in the estimate. If the customer changes the shortlist while a review is open, the server rejects that review’s batch and Sales reloads it. Ordinary worksheet saves also use the estimate version, so they cannot overwrite a concurrent reconciliation.

## Verification

Use the existing disposable local Supabase setup in [Estimate worksheet](estimate-worksheet.md#verification) and run `npm run test:estimates`. The Playwright suite covers selection and estimate creation, filters and notes, add/replace/remove, totals and persistence, multi-tenant isolation, duplicate requests, missing variant/SKU/price, stale selection reviews and concurrent worksheet changes.

Run the transaction regression test after applying the migrations to a disposable database.

```bash
psql "<disposable database URL>" -X -v ON_ERROR_STOP=1 -f tests/estimate-reconciliation.database.sql
```
