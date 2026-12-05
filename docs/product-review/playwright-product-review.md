# Vizora product review

4 December 2026 · Review baseline `0db3cd3` · Chromium via Playwright

## 1. Executive summary

**Promising but incomplete.** Vizora addresses a specific handoff failure. A customer and salesperson discuss several physical samples, then someone has to recover the exact SKU, preferred finish and unresolved questions when pricing the job. A shared selection can replace that reconstruction. Today the workflow stops at the saved customer decision. The salesperson still has to price and revise the job elsewhere.

The priority is a **priced selection worksheet** that starts from confirmed options, records quantities and units, and can be reopened and exported. The commercial test is whether that worksheet reduces measured time from visit to first estimate and makes follow-up easier across repeated visits. The review contains no customer demand or willingness-to-pay evidence.

## 2. Product understanding

**Code-inspected.** The README and product feature note describe an independent showroom workflow. The public site and demo introduce a visit-to-quote promise, signup provisions a showroom workspace, staff populate Products manually or through PDF review, and a salesperson shares selected items. The public session collects shortlist, comparison and note activity. A separate saved catalogue path creates reusable presentation material and a read-only customer link.

Next.js App Router serves the workspace, public pages and route handlers. Supabase provides Auth, database and private object storage. A Node worker runs Poppler and Tesseract for extraction. The vendor is the ownership root. Categories organize products, which have images and options. Catalogues store curated product selections, and catalogue share links track visits. Collaborative sessions have a selection membership table and a customer event history. Documents, jobs, checkpoints, candidates and assets support catalogue review. See [repository overview](../../README.md), [product requirements](../product-feature-note.md), [base schema](../../supabase/schema.sql), and [catalogue extraction](../catalogue-extraction.md).

| Persona | Current operating model |
| --- | --- |
| Showroom owner | Creates the workspace, manages branding and product data, reviews imports and curates catalogues. |
| Salesperson | Uses Sales view to create and follow up on selections. The mode is chosen within the workspace via a cookie. Staff invitations and workspace membership were not found in the reviewed ownership model. |
| Customer | Opens a share link without an account. Collaborative selections support customer actions. Reusable catalogue links present a read-only layout. |

## 3. Actual application workflows tested

The review used a fresh Docker Supabase project with the checked-in base schema and all migrations, a source copy in an isolated directory, and both Next.js development mode and a production-mode local preview. The existing app server and configured remote database were left untouched. Browser data was synthetic. No real messages were sent and no paid AI calls were made. Signup, owner interactions and customer interactions used normal browser UI. To isolate the public customer flow, a separate fixture selection was inserted into the local database. Its customer actions used the real app routes and storage. Database queries were limited to the disposable project. Collaborative customer and catalogue visitor checks used separate browser contexts.

The kitchen scenario used cabinet finish alternatives, a quartz countertop and a brass pull. The decision scenario was an olive finish preference with slab cost and installation open. A showroom would normally also capture a budget, dimensions, material constraints and categories of open decisions.

## 4. Playwright test results

| Flow | Result | Evidence |
| --- | --- | --- |
| Anonymous workspace access | **Observed.** The initial attempt redirected `/settings` to sign-in with the destination retained. A later attempt timed out during navigation. | Playwright route and heading assertion. |
| New owner signup | **Observed.** A valid signup provisioned the workspace and opened Customer sessions with its empty state. Invalid submission returned to signup. | [Owner empty state](../../output/playwright/product-review/01-owner-first-session.png). |
| Sign-in recovery | **Observed in part.** Bad credentials produced the login-failed redirect. The same-run recovery assertion timed out. Valid sign-ins succeeded in the catalogue suite. | Auth route and Playwright attempt. |
| Business profile | **Observed.** Edited business name, phone and brand colour in separate Settings sections. Waited for the save to succeed, reloaded and verified all three values. Logo upload was unverified. | [Brand settings screenshot](../../output/playwright/product-review/03-settings.png) and [trace](../../output/playwright/product-review/settings-workflow.zip). |
| Manual products | **Observed.** Created four SKUs with material, finish, colour, description and categories, uploaded a photo for the first, searched for its SKU, changed its finish and checked the updated detail. | [Product list](../../output/playwright/product-review/04-products.png), [edit](../../output/playwright/product-review/05-product-edit.png). |
| Catalogue management | **Observed.** Curated a reusable catalogue, added three products, removed one before saving, moved the second finish ahead of the first and inspected the preview. Saved and generated a read-only share link. A new tablet context displayed the two retained products. Downloaded the saved catalogue as a three-page PDF with the showroom name, Sand Oak first and River Olive second. | [Reorder](../../output/playwright/product-review/11-catalogue-reorder.png), [tablet](../../output/playwright/product-review/12-tablet-catalogue.png), [builder trace](../../output/playwright/product-review/catalogue-builder.zip). |
| Session creation | **Observed.** Selected the kitchen products and submitted the new customer session. The UI reached Session ready with QR, share and open controls, despite a redundant submit-locator wait timing out. | [Session-ready screenshot](../../output/playwright/product-review/06-session-ready.png), [owner preview trace](../../output/playwright/product-review/owner-preview-workflow.zip). |
| Sales follow-up and lifecycle | **Observed.** Matched the saved note to the live owner-created session, reopened its exact salesperson pane and verified the note and shortlist. Archived the session, confirmed that its public link still opened, and reopened it successfully (HTTP 200). The account menu switched to Sales view, redirected Settings to Catalogue, and switched back. | [Sales follow-up](../../output/playwright/product-review/10-sales-followup.png), [follow-up trace](../../output/playwright/product-review/sales-followup-verified.zip), [archive trace](../../output/playwright/product-review/session-lifecycle.zip). |
| Public customer journey | **Observed.** Opened a seeded session anonymously at 390 × 844. Saved two options, filtered to the shortlist, compared, marked an option Discussed, added a note and reloaded. A fresh 768 × 1024 context recovered the shortlist. | [Mobile trace](../../output/playwright/product-review/seeded-customer.zip). |
| PDF upload and candidate persistence | **Observed.** Uploaded an image-only scan and a text PDF with two product blocks. Both reached review and matching candidates were read from the database. | [Import trace](../../output/playwright/product-review/pdf-review.zip). |
| Catalogue browser regression | **Observed test outcome.** The development run stopped at login. The initial production run passed upload, then a test locator matched both “Saved catalogues” and “No saved catalogues yet”. A temporary test copy with an exact heading locator passed **9/9** in the production preview. This covered original/candidate persistence, manual correction, bulk approval, duplicate rejection, malformed-file retry, tenant isolation, search/filter/archive, Studio texture fallback and approval with a source-page image fallback. | [Dev trace](../../output/playwright/product-review/catalogue-suite-login.zip), [production review trace](../../output/playwright/product-review/catalogue-suite-review.zip), [tenant trace](../../output/playwright/product-review/catalogue-tenant-isolation.zip). |
| Catalogue processing checks | The repository's non-browser extractor suite passed **13/13**. The rollback-only SQL regression completed successfully. These checks exercise different layers from the browser. | [Extractor tests](../../tests/catalogue.test.mjs) and [database checks](../../tests/catalogue.database.sql). |

## 5. Screenshots and trace references

| Artifact | Reference |
| --- | --- |
| Owner reaches the workspace | [Signup and empty state](../../output/playwright/product-review/01-owner-first-session.png) |
| Settings and product evidence | [Settings](../../output/playwright/product-review/03-settings.png), [product list](../../output/playwright/product-review/04-products.png), [edited product](../../output/playwright/product-review/05-product-edit.png) |
| Owner navigation and harness timeouts | [Playwright trace](../../output/playwright/product-review/owner-workflow.zip) |
| Catalogue suite stops before upload in dev | [Playwright trace](../../output/playwright/product-review/catalogue-suite-login.zip) |
| Mobile customer and comparison | [Mobile](../../output/playwright/product-review/seeded-mobile.png), [comparison](../../output/playwright/product-review/seeded-compare.png), [reload](../../output/playwright/product-review/seeded-mobile-persisted.png), [tablet](../../output/playwright/product-review/seeded-tablet.png), [trace](../../output/playwright/product-review/seeded-customer.zip) |
| Live session and salesperson follow-up | [Session QR](../../output/playwright/product-review/06-session-ready.png), [customer](../../output/playwright/product-review/07-live-mobile-customer.png), [sales note](../../output/playwright/product-review/10-sales-followup.png), [follow-up trace](../../output/playwright/product-review/sales-followup-verified.zip) |
| Saved catalogue and separate tablet viewer | [Reorder](../../output/playwright/product-review/11-catalogue-reorder.png), [tablet](../../output/playwright/product-review/12-tablet-catalogue.png), [builder trace](../../output/playwright/product-review/catalogue-builder.zip) |
| PDF worker output and review | [Scanned PDF](../../output/playwright/product-review/14-pdf-scan.png), [two-product page](../../output/playwright/product-review/14-pdf-two-products.png), [trace](../../output/playwright/product-review/pdf-review.zip) |

Artifacts contain synthetic fixture content only and are scoped to the local review. Trace archives are intended for local viewing with the repository's Playwright CLI.

## 6. Functional gaps

| Evidence | Business impact | Correction |
| --- | --- | --- |
| **Code-inspected · P0.** Session creation accepts title, customer, catalogue and product IDs. There are no structured requirements or project decision groups. See [session schema](../../lib/schemas/session.ts). | The customer’s budget, preferred colours and materials are lost or buried in product notes. | Add a short, optional visit brief with budget range, material and colour preferences, and open questions. Group choices by cabinet, countertop and hardware, with a preferred item and alternates per group. |
| **Code-inspected · P0.** Existing session write operations cover status and duplication. See [session route](../../app/api/sessions/%5Bid%5D/route.ts). | A substitution can force a second link and split the decision history. | Allow versioned edits to products on the existing link. Preserve past notes and indicate replaced or unavailable items. |
| **Code-inspected · P0.** Product and session models lack unit rates, pricing bases and quote records. | The owner needs a second data-entry step before they can send an estimate. | Start the worksheet from selected SKUs and capture editable pricing lines with notes and terms. |
| **Inferred · P1.** Product entry and supplier review introduce a second place to maintain showroom data. | The owner can abandon setup before the first session. | Start with the best-selling 30–50 SKUs and measure import corrections per usable product. Add a repeatable batch update path before expanding to the full library. |

## 7. Broken workflows and bugs

| Finding | Scope and impact | Correction |
| --- | --- | --- |
| **Observed · Environment.** Repeat route timeouts blocked development-mode checks. Production preview recovered the seeded public journey and PDF uploads. | The cause remains unverified. During development-mode testing it blocked confirmation of settings, product writes, session creation and import. The development server showed compilation and upstream latency. | Repeat the same workflows in a stable isolated preview and capture page, API and worker timings before attributing a product defect. |
| **Observed · P1.** Manual entry rejected a case-variant SKU and showed “A product already uses this SKU,” with HTTP 500. | Duplicate prevention worked in the tested case. An expected record conflict is reported as a server failure, which makes API monitoring and recovery noisier. | Return 409 with a field-level conflict and keep entered values in the editor. [Screenshot](../../output/playwright/product-review/16-manual-duplicate.png). |
| **Observed · P1 investigation.** A React hydration attribute mismatch appeared in the workspace after signup. | The console diff showed a caret-color attribute on the hidden logout input. Signup still completed. Production reproducibility is open. | Recheck in a clean browser profile and production build. Correct server/client divergence if it reproduces. |
| **Observed and code-inspected · P0.** Archive moved the session to the archived list. A new browser context still opened its link with HTTP 200. Public event lookup also resolves by token without checking status in source. | An operator can reasonably expect a retired selection to have a clear lifecycle. Historic notes and editable customer links need distinct controls. | Add explicit unpublish/revoke behavior, apply it consistently to reads and writes, and show the link's availability in Sales view. |

**Code-inspected · P0.** Public session actions update optimistically. The browser swallows fetch failures and does not check HTTP success in `recordEvent`. A failed save can look successful until reload. Add pending and failed states for shortlist and note writes, retry with a stable action ID, and confirm persisted state. See [customer selection view](../../components/session/collaborative-session-view.tsx).

**Code-inspected · P1.** The documented review workflow can surface partially failed uploads, but offers no targeted retry for pages after partial results enter review. Give the operator a page-level retry that preserves reviewed and published candidates. See [catalogue extraction notes](../catalogue-extraction.md).

## 8. PDF extraction quality assessment

The reviewed pipeline is human-in-the-loop. Upload acceptance means the PDF is queued. Candidate completion, usable data and publication are separate outcomes.

| Fixture | Observed browser and database outcome |
| --- | --- |
| Checked-in three-page railing catalogue | The production browser regression verified the original PDF bytes in Storage, a single persisted candidate on page 3, a source preview and an embedded image retained as weak evidence. The image stayed unassigned. Staff replaced the image, corrected the colour and category, and bulk-approved the product. Name/SKU, search and published compatibility were checked in the suite. |
| One-page image-only quartz sheet | Upload reached `review_required` with one page-one candidate. It recorded `local-ocr`, “Quartz Sample”, 79×300 cm, 15 mm, Polish and Color body. No SKU was printed and the DB value remained null. The preview was present and no embedded image was assigned. |
| One-page two-product supplier-style sheet | Upload reached `review_required` with two candidates, both on page one. AUD-11 and AUD-12 were correct, with their Oak veneer/Matte and Quartz/Honed values. Olive and Sand were stored as variant text for AUD-11. Both candidates had source previews and no suggested crop. The printed category lines and per-square-foot prices did not become structured candidate values. |

**Observed · P1.** Both PDFs required operator review. The synthetic multi-product page had 2/2 product and SKU matches. Both explicit category labels were absent from the saved candidate fields. The upload category cannot stand in for distinct product categories on mixed pages. Support extraction of explicit category lines with evidence and require a human-readable mapping before approval. See the [two-product review](../../output/playwright/product-review/14-pdf-two-products.png).

**Independent non-browser check.** Re-running the checked-in evaluation with the current extractor on the included corpus yielded 7/7 product matches, 7/7 expected category and SKU fields, 9/9 annotated attributes, 3/3 image checks and 2/2 duplicate decisions. The image-only fixture passed the local OCR test, and labelled multi-product extraction also passed. The rail sample is a three-page Vizora-branded fixture, with one expected product on page three. The fixture check expects the candidate to have a source preview and the weakly associated embedded image to remain unassigned. The SQL suite exercises candidate publication, tenant checks and import removal in rolled-back transactions. These results do not estimate production accuracy.

**Code-inspected · P0.** The candidate field schema supports technical attributes and variant text without a structured price, currency, quantity basis or effective date. Treat printed prices as source evidence pending human confirmation. Image confidence needs the same treatment. A source page is a valuable audit reference and can contain a competitor image, other products or supplier-only content. Make it explicit when a public product card will use a source page. See [candidate fields](../../lib/catalogue/model.mjs) and [catalogue workflow](../catalogue-extraction.md).

**Unverified.** Production accuracy and throughput on long, multilingual or low-resolution supplier catalogues. A representative holdout should score product precision and recall, correct SKU, complete options, category fit, wrong automatic image associations, correction time and unseen pages or products. Report denominators and supplier formats. The repo’s historical small annotated corpus is development evidence.

## 9. Product categorization assessment

**Code-inspected.** Categories serve product browsing, customer grouping, PDF review and Studio surface compatibility. The extractor can suggest a category and subcategory and leave ambiguous records unclassified. Upload category is a hint. Accuracy also depends on whether reviewers map supplier language into consistent names.

**Inferred · P1.** Use a compact showroom taxonomy with Cabinet finishes, Countertops and Hardware as initial browse groups. Allow aliases and batch reassignment from supplier terms. Keep colour, finish, material and supplier as separate fields. Review category suggestions alongside the SKU and source page. Track the rate of uncategorized records and operator overrides by supplier. Use the working taxonomy for customer decision groups before extending it for Studio. The browser suite verified a reviewed category correction reached the approved product and drove cabinet compatibility.

## 10. Customer experience assessment

**Observed.** In the production-mode preview, an account-free mobile visitor shortlisted two choices, opened their comparison, marked the olive option Discussed and saved “Olive preferred. Confirm slab cost and installation.” The note write returned HTTP 200. The note and shortlist survived reload. A fresh tablet browser context saw the two shortlisted items without the original browser’s storage. The viewport and document widths matched at 390 and 768 CSS pixels. The fixture had no photos, so these assertions cover layout and decisions for text-first cards. A read-only database query confirmed two shortlist events, one note, one Discussed event, one comparison, three opens and one revisit. See the [customer trace](../../output/playwright/product-review/seeded-customer.zip). A second journey used a live owner-created selection with an uploaded photo. The anonymous visitor opened photo zoom, saved an option, added a note, and opened the share dialog. Both writes returned HTTP 200. [Live mobile screenshot](../../output/playwright/product-review/07-live-mobile-customer.png).

**Code-inspected.** The collaborative view presents category groups, product photos and details, a shortlist filter, two- or three-way comparison, and product-specific notes. No text search or materials filter is shown in that view. A “Discussed” toggle and notes communicate a preference, while structured trade-offs between mutually exclusive options remain open.

**Inferred.** A curated mobile list with plain-language dimensions, photos and comparison can outperform a long PDF when the customer is choosing among three finishes. A PDF remains fast for browsing a full supplier range. WhatsApp remains the natural way to ask a question or forward the link. Vizora earns its place by preserving exact decisions and giving sales a place to act on them. Customers have a better reason to return after the showroom resolves a question, updates availability or publishes an estimate.

## 11. Selection-to-quotation assessment

| Output | Current capability | Minimum useful version |
| --- | --- | --- |
| Product selection | Shared session displays choices. Playwright downloaded a three-page branded, read-only catalogue PDF and verified the two chosen cabinet products and their order. | A dated, customer-specific selection snapshot with exact option/SKU, photos, decisions and unresolved questions. |
| Budget estimate | No pricing inputs, line arithmetic or saved estimate found in the reviewed paths. | Start from selected options, enter quantity, unit and rate, add manual lines and allowances, preview totals, and save a dated estimate with assumptions and a link or PDF. Build this first. |
| Formal quotation | No quote record, customer-facing quote revisions or formal totals found. | Add a document number, validity, applicable tax details, discount scope, service and installation charges, brand/contact details, terms and a revision history. Support a client-safe export and access control. |

**P0 acceptance example.** Verify cabinet at 14 running ft × $42 = $588, countertop at 32 sq ft × $58 = $1,856, and eight hardware sets × $12 = $96. Product subtotal is $2,540. A $100 discount and $450 installation produce $2,890 before tax. At a hypothetical 8% tax applied to that full subtotal, tax is $231.20 and the total is $3,121.20. A real implementation needs explicitly configurable tax treatment, currency rounding, decimal quantities and a manual fixed-price item. A revision must preserve the old price and approved SKU even when the product master changes. No quote calculation was available to run in Vizora.

## 12. UX audit

**Observed.** The newly created account lands on a clear empty state with a New session button. The page presents six workspace destinations before a product has been configured, and Settings is reached through the account area. The first run surfaced a login hero LCP warning and several development preload warnings. Product name and SKU were explicitly required. The product form kept description and tags in a collapsible section. The catalogue builder was a four-step flow with a reusable preview and saved draft. Creating a separate session involved an additional product-selection step when starting from scratch. These observations do not establish mobile load time.

**Inferred · P1.** A salesperson handling samples needs the selection builder, comparison and follow-up within one path. Navigation splits reusable Catalogue, Customer Sessions, Projects and Design Studio. Terms also vary between catalogue/catalog, session and project. Use one entry point labeled Customer selections for live sales. Put imported product review under a clearly named Products area and keep the reusable catalogue accessible to owners. Use three intentional actions during the visit: add a choice, mark its status and share it. Measure step count and completion while staff are talking with a customer.

**Unverified.** Complete keyboard and screen-reader journeys, WCAG compliance, actual touch hardware, and throttled-network responsiveness. Include keyboard-only creation, focus return, readable side-by-side labels at narrow widths, large hit targets and announcement of save failures in the next verification pass.

## 13. Technical reliability assessment

**Observed.** A disposable service-role read through the local Supabase REST endpoint returned 200 in a diagnostic request. Authenticated requests for Settings and bootstrap exceeded a 15-second diagnostic cutoff. Some Playwright navigation attempts reached longer timeouts. Direct SQL checks completed in the same stack. A wrong-password response and an anonymous route redirect were seen. The production-preview catalogue suite logged in separately as two fixture tenants. Browser search by SKU/name and category filtering were exercised, along with product archival and archived views. The second tenant saw no first-tenant jobs, candidates or active products, and the review and private Storage checks denied access across tenants. These checks cover the catalogue path. These local measurements leave production performance unverified.

**Code-inspected · P0.** The vendor isolation migration uses vendor-scoped ownership, service-only table access and private buckets. API handlers resolve the tenant on the server. Because the server uses a privileged Supabase client, each handler's tenant filter is still important. The Owner/Sales switch is a view preference. Signup provisions a confirmed account server-side. Verify intended email verification and recovery policies before a commercial rollout. If multiple staff are offered, implement workspace memberships and enforce privileges server-side before marketing role-based access. See [isolation migration](../../supabase/migrations/20261128052329_vendor_isolation.sql) and [role switch](../../lib/workspace-role-action.ts).

**Code-inspected · P0.** Public customer links are bearer links. Anyone given a link can potentially view customer-facing selection content and submit the supported actions until the link is disabled by an explicit lifecycle rule. The public page asks search engines not to index it, but links can be forwarded. Set clear expectations and keep sensitive contact or quote data out of public views until link revocation and explicit visibility rules have been tested.

**Unverified.** Production latency, large catalogue browsing and filtering, mobile CPU/network, full RLS policy matrix, load, connection loss, concurrently repeated submissions, image URL expiry and recovery. Use a separate 300–1,000 SKU workspace, multiple supplier imports and a mid-range mobile device to measure p50/p95 time to search, open and share. Server-side pagination in catalogue queries does not establish capacity for every workspace page.

## 14. Business value assessment

| Question | Independent judgment |
| --- | --- |
| Salesperson time and administrative work | Fewer screenshot and SKU lookups are plausible once the products are entered. Upload review and manual re-entry can offset early savings. Time the same staff member doing a comparable job with and without Vizora. |
| Faster customer decisions | A narrow comparison and durable notes help settle a finish. Price and feasibility decisions remain open until staff follow up. |
| Avoid losing choices | A persistent shareable shortlist is the clearest mechanism. The product also needs a reliable writes experience and a way to revise choices in place. |
| Faster quotation | A clean SKU handoff can save reconstruction time. Direct quotation time savings remain unmeasured, and pricing requires another workflow. |
| More visits turning into quotes | Plausible if staff can resume every open visit and quickly price decisions. Track the share-to-shortlist and visit-to-first-estimate rates. |
| Better follow-up | Shortlists, notes and revisits give a reason and topic to follow up. Staff still need a simple next step and unresolved questions list. |
| Monthly payment | Recurring value depends on weekly use across enough visits, time recovered from rework, and a reliable estimate handoff. Repeat usage and willingness to pay are unverified. |

## 15. Competitive positioning

| Existing workflow | Vizora’s opportunity |
| --- | --- |
| Supplier PDFs and printed catalogues | Reuse searchable, reviewed SKUs and photos across visits. Supplier documents still carry the full range and technical source of truth. |
| WhatsApp | Send one selection link through the usual conversation channel. WhatsApp Business already offers catalogues, so sharing alone is weak differentiation. [WhatsApp Business commerce policy](https://business.whatsapp.com/policy/preview?lang=es_LA) |
| Excel and quotation software | Feed exact choices into a pricing worksheet or export. These tools already handle arithmetic and familiar quotation templates. Replacing them requires a measurable workflow advantage. |
| Kitchen design software | Let staff compare physical finish choices before or alongside design. Established design products already train users to produce quotation reports from a design. [Cyncly Design Flex training](https://learning.2020spaces.com/design-us/learn/course/external/view/elearning/6/getting-started-with-2020-design-v11) |

## 16. Pricing assessment

These USD tiers are hypotheses. The measures below are proposed pilot gates and carry no implied willingness to pay.

| Monthly price | Proposition | Minimum functionality and evidence |
| --- | --- | --- |
| $29 | Lightweight selection sharing | 30–50 useful SKUs with a fast start, durable notes and shortlist, reusable templates, and steady use. Show a recurring reduction in reconstructing visit notes. |
| $49 | Independent showroom core | Repeatable supplier setup, requirements, revisable selection and basic estimate/export. Demonstrate a median 15 minutes saved per qualifying quote and regular weekly use with the showroom’s own staff. |
| $59 | Frequent quote preparation | Batch product maintenance, review quality controls, mixed-unit estimate lines and revision history. Demonstrate repeated use of saved estimate versions and fewer manual corrections. |
| $99 | Multi-person sales workspace | Secure staff access, branded formal quotes with taxes and fees, quote history and handoff to existing systems. Demonstrate team adoption and fewer lost or delayed quotes across staff. |

## 17. P0/P1/P2 roadmap

| Priority | Deliverable | Acceptance evidence |
| --- | --- | --- |
| P0 | Requirements and customer sessions | Create a selection from a short requirements brief, share it, preserve confirmed and held items, and update the same link. |
| P0 | Customer comparison and notes | Compare two or three alternatives with photos and material, finish and exact option SKU. Show save failures and confirm durable changes. |
| P0 | Quote handoff and budget estimation | Turn selected items into a persisted, exportable priced estimate with editable units, quantities and charges. Verify arithmetic and retain the original estimate on edit. |
| P0 | Reliable PDF-assisted setup and product categorization for the supported formats | Finish upload through review and publication with page evidence, trustworthy SKU handling, conservative image matching and clear failure recovery. Keep assisted import available when source formats vary. |
| P1 | Bulk product maintenance and category aliases | Batch update and filter hundreds of items with easy recovery and predictable variant/SKU rules. |
| P1 | Formal quotes and revisions | Add configurable taxes, discounts, installation, terms, branded output and customer-safe revision IDs. Promote earlier if pilot showrooms require formal quotes for normal use. |
| P1 | Workspace memberships and basic follow-up queue | Support owner and staff with enforced server roles. Show next actions for unresolved decisions and pending estimates. |
| P2 | Product combinations | Compare grouped bundles across cabinet, counter and hardware once staff have validated single-item decisions and mixed-unit estimates. Evaluate impact on decision time. |
| P2 | Focused analytics and integrations | Measure visit-to-estimate conversion and export to the quote tools actually used by participating showrooms. |

## 18. Features to remove or defer

- **3D Design Studio and AI visualization.** Defer as primary navigation and commercial work. Test whether using them improves a concrete quote or design decision before investing.
- **Full CRM and advanced analytics.** Defer pipeline automation, marketing outreach and broad dashboards. A session and its next action cover the immediate follow-up requirement.
- **Multiple catalogue layouts.** Keep a usable branded catalogue template. Deprioritize presentation variations while the customer decision and estimate path is incomplete.
- **Accounting, stock and ERP.** Preserve SKU and pricing exports so these workflows remain in existing systems.

## 19. Final commercial readiness verdict

| Dimension | Score / 10 | Basis |
| --- | ---: | --- |
| Problem clarity | 8 | Exact finish choices and the price handoff describe a specific task. |
| Product concept | 7 | One shareable record ties the visit to customer activity. |
| UX/UI | 6 | The main screens have clear primary actions. Workspace terminology complicates discovery. |
| Workflow completeness | 5 | Sharing and follow-up comprise a meaningful segment. Requirements and revisions matter for repeat use. |
| Product data quality | 5 | Structured fields and review evidence exist. Supplier coverage and image accuracy require validation. |
| Customer usability | 7 | Account-free mobile access fits the scenario. Preference management is limited. |
| Salesperson usability | 6 | A quick selection can support the visit. Later stages need workarounds. |
| Selection-to-quote workflow | 2 | SKU and preference handoff exists. Pricing and estimate generation are absent. |
| Differentiation | 5 | The decision history is distinct from basic catalogue sharing. Its productivity effect is unmeasured. |
| Commercial readiness | 4 | A concrete workflow exists, with unresolved value and operational gaps before selling. |

1. **What is Vizora today?** A product library, catalogue publisher and shared customer selection workspace with feedback for the salesperson.
2. **Which product is it?** An early showroom sales tool centered on a digital catalogue and customer selections. Quotation currently happens outside it.
3. **Strongest problem solved?** Retrieving the exact SKU, finish and customer preference after a showroom visit.
4. **Biggest reason a showroom would decline?** Staff must maintain a second product library and still reconstruct pricing elsewhere.
5. **Most important next feature?** A persisted estimate worksheet seeded from approved selections with quantities, units and a shareable export.
6. **What should be deferred?** An AI room renderer, a full 3D planner overhaul, a full CRM and a general analytics suite.
7. **Smallest commercially viable version?** A curated SKU library with reliable assisted imports, a short requirements brief, a revisable customer selection link, persistent decisions and an estimate export.
8. **Continue, pivot or stop?** Continue with a narrow visit-to-estimate focus and use early showroom work to validate onboarding cost and repeat usage.
9. **What would justify $49/month?** Show repeat weekly use, reliable setup and a measurable median time saving from visit to usable estimate. Test price with a real purchase or paid continuation decision.
10. **What should five real showrooms test?** Use their own supplier PDFs and 30–50 common SKUs. Record three comparable baseline visits per shop, then run at least five eligible visits using Vizora in each. Measure setup hours, PDF corrections, selection share rate, customer returns, time to estimate, quote conversion and correction rates. Interview staff and customers on unresolved decisions. Ask for a paid continuation after four weeks.

**Promising but incomplete.**
