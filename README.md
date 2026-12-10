# Vizora

Vizora helps independent showrooms guide customers from a showroom visit to a buying decision.

## Setup

1. Create a Supabase project.
2. Initialize and migrate the database using the [vendor isolation cutover](docs/stage-2a-cutover.md).
3. Copy `.env.example` to `.env.local`. Set the Supabase values and the exact `NEXT_PUBLIC_APP_URL` origin.
4. Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Showroom onboarding and team access

Apply [the showroom onboarding migration](supabase/migrations/20261210120000_showroom_onboarding.sql) before releasing the app. New registrations get an onboarding checklist. Existing showrooms retain their dashboard.

For team invitations and sales sign-in, enable Supabase email magic links, configure SMTP for the intended recipients, and allow the app’s `/auth/team-invite` redirect in Supabase Auth URL Configuration. Include the invitation query string in the allowlist pattern, for example `https://app.example.com/auth/team-invite*`. Use the default confirmation URL in the relevant email templates. [Supabase passwordless sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless) covers the provider settings.

## Product catalogue digitisation

Open **Catalogue → PDF imports** and choose **Upload Catalogue** to select searchable or scanned PDFs. **Uploaded documents** tracks progress. Use the **Review queue** to compare extracted products with their source pages, correct details, and approve additions to **Products**.

Apply the catalogue migrations in this order, after the base schema and vendor isolation migration are in place.

1. `supabase/migrations/20261130090000_catalogue_digitisation.sql` creates the catalogue tables and worker functions.
2. `supabase/migrations/20261203120000_catalogue_review_and_checkpoints.sql` adds checkpoints, category hierarchy, and review operations.
3. `supabase/migrations/20261204120000_catalogue_delete_import.sql` adds deletion for past imports.

If the second migration reports that `public.ingestion_jobs` is missing, check the selected Supabase project and apply the first migration there before retrying. See [catalogue extraction setup](docs/catalogue-extraction.md#database-setup).

In development, `npm run dev` starts Next.js and the catalogue worker together. Use `npm run dev:app` to start only Next.js. For a deployed app, run the worker separately with access to the same Supabase environment. The worker requires Node.js 22+, Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`, `pdfimages`, and `pdftohtml`), and Tesseract with English language data. Install `poppler tesseract` with Homebrew on macOS or `poppler-utils tesseract-ocr tesseract-ocr-eng` with apt on Debian or Ubuntu.

```bash
npm run catalogue:worker
```

The worker extracts embedded PDF text and uses local OCR on pages with little or no usable text. Rules recognise labelled products, simple tables, product code and title layouts, and slab specifications. The worker processes up to two jobs at a time. Use a persistent worker host and allow 21 MB request bodies for PDFs up to 20 MB plus multipart overhead. Upload unlocked PDFs with up to 300 pages.

Extraction runs on the worker host without a cloud AI service. The app stores source PDFs and review previews in the private `catalogue-sources` bucket and product photos in the private `product-images` bucket. Source evidence is preserved for review. Embedded images are suggested only when a single candidate has a dominant image on the page.

Design Studio can read the catalogue via `GET /api/catalogue/active?surface=cabinet&offset=0`. Results contain up to 24 active products, category-based surface compatibility, variant options, material attributes and signed assets. The available surface values are `cabinet`, `countertop`, `backsplash`, `floor` and `wall`. Seamless textures require ready status and compatible asset metadata. The existing 3D scene still uses its POC library.

### Catalogue tests

```bash
npm run test:catalogue
psql "<disposable database URL>" -v ON_ERROR_STOP=1 -f tests/catalogue.database.sql
```

For the browser suite, start a disposable **local** Supabase stack with the base schema and all migrations. Stop any separate catalogue workers on that stack. Export `CATALOGUE_TEST_SUPABASE_URL`, `CATALOGUE_TEST_SUPABASE_ANON_KEY`, and `CATALOGUE_TEST_SUPABASE_SERVICE_ROLE_KEY`. Install Chromium with `npx playwright install chromium` or set `CATALOGUE_TEST_BROWSER_CHANNEL=chrome` to use an installed Chrome. The suite starts its own Next.js server and extraction worker, uses temporary showroom accounts, and covers approval, Storage, tenant isolation and failure recovery.

```bash
npm run test:catalogue:e2e
```

## AI Product Image Edge Function

`supabase/functions/product-image-ai` analyzes a product image with OpenAI,
generates premium catalog metadata, and can write a transparent PNG cutout back
to `product-images`.

Deploy it after the Supabase project is connected:

```bash
supabase functions deploy product-image-ai
supabase secrets set OPENAI_API_KEY=...
```

Optional model/quality controls:

```bash
supabase secrets set OPENAI_VISION_MODEL=gpt-5-mini OPENAI_IMAGE_MODEL=gpt-image-1.5 OPENAI_IMAGE_QUALITY=high OPENAI_IMAGE_SIZE=auto
```

The product page uses `/api/products/[id]/ai-enrich`, which invokes the Edge
Function with the primary product image, updates description/material/finish/tags,
stores the full AI analysis in `products.ai_metadata`, and saves the
background-removed transparent PNG cutout as an additional product image.

## Product focus

A salesperson creates a selection from the products discussed during a visit and shares one link. Customers use it to compare finishes and materials, shortlist options together, and leave notes. The salesperson checks opens, revisits, and shortlists before following up about changes or a quote.

Evaluate features by whether they improve product selection, customer collaboration, visibility into selection activity, or salesperson follow-up. Keep accounting, inventory management, ERP, general project management, and full CRM workflows in dedicated systems. Apply the same test to AI features. For example, extracting material and finish details helps customers compare products.

## MVP Boundaries

- Salespeople sign in at `/login`. Each account has its own vendor workspace.
- A customer selection link opens without a customer account.
- No payments.
- No marketplace.
- No AR.
- No recommendation engine.
- No full analytics.

### Estimate worksheet

See [Estimate worksheet](docs/estimate-worksheet.md) for pricing and draft recovery, and [Selection-to-estimate reconciliation](docs/selection-estimate-reconciliation.md) for customer decisions, Sales review, migrations, and tests.
