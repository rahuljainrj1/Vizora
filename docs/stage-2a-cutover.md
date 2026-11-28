# Stage 2a vendor isolation cutover

Use a fresh or restored staging project first. Keep a recoverable database backup and capture the grants, RLS policies and bucket settings before touching the existing project.

## Dry run and rollback

1. On a fresh project, load `supabase/schema.sql` once as the pre-isolation baseline. On an existing project, verify the checked-in baseline tables and prior migrations are present. Running the baseline again after Stage 2a would reset its RLS and bucket settings.
2. Identify the legacy workspace by its deployed `VIZORA_VENDOR_ID` or, if it was unset, the first vendor by creation date. Create or identify the intended confirmed Supabase Auth user. Record both UUIDs before the user first signs in through Vizora. Signing in through Vizora provisions a separate workspace when the user is unlinked.
3. Run the rehearsal against that database. It executes the migration and optional owner binding in a transaction, reports ownership counts and rolls back. It acquires migration locks while it runs. On an empty fresh project, omit both `-v` options. Review additional vendor roots, failed constraints and stale catalogue references before proceeding. Existing vendor IDs are retained, and child ownership is copied from each root through its parent. No data is merged across roots.

   ```sh
   psql "$VIZORA_DATABASE_URL" -v legacy_vendor_id="$LEGACY_VENDOR_ID" \
     -v legacy_owner_user_id="$LEGACY_OWNER_USER_ID" \
     -f supabase/scripts/dry-run-vendor-isolation.sql
   ```

4. Before applying, schedule the application, SQL and AI function cutover together. The previous app version expects public storage URLs. Roll back a failed SQL transaction with `ROLLBACK`. After commit, prefer a forward fix with the service-only grants and private buckets intact. If restoring a snapshot, take the site private first and preserve changes made since the backup. The old application exposes its workspace APIs, so returning it to public traffic would reopen access. Do not drop owner columns or reset the baseline to roll back.

## Apply after review

Use the project's migration workflow or apply the migration and optional legacy binding atomically with psql. Record the migration in the project's migration history if it was applied outside the existing migration workflow.

```sh
psql "$VIZORA_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
  -v legacy_vendor_id="$LEGACY_VENDOR_ID" -v legacy_owner_user_id="$LEGACY_OWNER_USER_ID" \
  -f supabase/migrations/20261128052329_vendor_isolation.sql \
  -f supabase/scripts/bind-legacy-vendor.sql
```

For SQL Editor, paste the migration into a transaction. To bind a legacy vendor, set the two `vizora.legacy_*` parameters with the verified UUIDs inside that transaction and run the `DO` block from the binding script. Omit the binding on an empty project.

Set `NEXT_PUBLIC_APP_URL` to the exact HTTPS app origin (loopback HTTP is allowed for local testing) and use the same origin as the Supabase Auth Site URL. Allow the app's `/auth/callback` redirect, including its `next` query parameter. Use the existing anon and service-role keys. Remove the app's legacy `VIZORA_VENDOR_ID` setting once the old workspace is bound. Deploy the updated AI Edge Function before restoring AI access.

All 11 app tables have RLS with service-only access. Supabase Auth and Storage system tables retain their platform policies. Vizora's buckets are private and a restrictive object policy excludes anonymous and authenticated callers. Existing object paths and selection URLs stay the same. Old direct Storage URLs require a signed URL after cutover.

## Recover an operator who signed in before binding

A confirmed, unlinked account receives its own vendor ID on first sign-in. It has access only to that new workspace. The binding script refuses to attach the same Auth ID to the legacy workspace while it still owns the new one because `vendors.owner_user_id` is unique.

1. Pause app access for the affected operator and confirm the exact Auth user ID, provisional vendor ID and legacy vendor ID using the database. Verify who owns the legacy vendor before changing either row.
2. Inspect the provisional workspace for products, categories, catalogues, sessions and Storage objects. If it contains work, preserve it and agree on its owner before proceeding. Detaching an owner from a populated workspace would lock that operator out of the workspace.
3. If the provisional workspace is confirmed empty, take a backup. In one transaction, clear `owner_user_id` on the provisional row with a predicate matching **both** its ID and the expected Auth user ID. Verify exactly one row changed. Run the legacy binding block with the verified IDs, then commit. Roll back on a missing row, a conflicting owner or unexpected data. Keep the provisional row for review.
4. Have the operator sign out and back in. Confirm the admin workspace resolves to the legacy vendor ID and that a pre-migration link still opens logged out. Bind the account before exposing sign-in during the normal cutover.
