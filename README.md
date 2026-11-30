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

## Product catalogue digitisation

The sidebar’s **Catalogue** opens the showroom product library at /products. Use **Upload Catalogue** to select one or more searchable PDFs, then provide any optional extraction hints. Open **Uploaded documents** to track progress and **Review queue** to compare each candidate with its source, save corrections, or approve it. Approvals publish to the existing product library. **Add Product** and **Manage products** open the existing manual workflow.

The catalogue migration is `supabase/migrations/20261130090000_catalogue_digitisation.sql`. Apply it after the vendor isolation migration. Run the Next.js app and the catalogue worker as separate processes with access to the same Supabase environment. The worker requires Node.js 22+ and Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`, and `pdfimages`).

```bash
npm run catalogue:worker
```

The worker claims jobs in PostgreSQL and processes two jobs at a time. Use a persistent worker host because the app only queues requests. Allow 21 MB request bodies on the app host for 20 MB file uploads and multipart overhead. PDFs can contain up to 300 pages. Open password-protected PDFs and OCR image-only scans before uploading. The built-in parser recognizes labelled product blocks, simple product tables, and common product code/title layouts. It preserves text evidence and attempts image association when a page has a single candidate and a dominant embedded image. The page preview is a separate asset.

For optional text extraction with OpenAI, set `CATALOGUE_OPENAI_API_KEY` on the worker. `CATALOGUE_OPENAI_MODEL` defaults to `gpt-4.1-mini`. Enabling this sends extracted page text and optional hints to OpenAI. Candidate contents and confidence remain subject to review. The worker stores the original PDF and review page previews in the private `catalogue-sources` bucket, and embedded or replacement product photos in the existing private `product-images` bucket. The app authorizes access using the showroom account and generates expiring URLs.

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
