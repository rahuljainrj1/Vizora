# Task 07 · Component library standardisation

## Audit and migrations

| Finding | Change |
| --- | --- |
| Catalogue, session creation and estimate editing had separate control classes, with inconsistent focus rings, field heights and error treatment. | Input, Textarea, native Select and OptionSelect share token-based control styles. FormField aligns labels, hints and errors in product details, session creation, showroom settings and onboarding. Search controls use the native search type. Password, number and date fields use the native input types. |
| Catalogue review selection used a small native checkbox while library filters used a separate Radix control. Product switches also had short touch targets. | Shared Checkbox and Switch keep compact visual indicators inside 44px touch targets. Design Studio uses the shared native Radio and retains browser radio-group keyboard behavior. |
| PDF removal, session archival and customer-link revocation had separate modal layouts. | ConfirmDialog standardises the safe initial focus, busy and error states, action layout and focus return. Catalogue pages share the same Pagination component. |
| Catalogue statuses and session statuses used duplicate chip styles. Loading placeholders had two implementations. | Badge provides compact sizing. Workspace feedback re-exports the shared Skeleton. Catalogue and session empty states use the existing EmptyState pattern. Toast dismissal uses the shared icon button. |
| Product tiles and customer comparison repeated card and overflow styles. | Catalogue tiles use the interactive Card, customer products use Card with their native article semantics, and comparison uses Table with a labelled scroll region. Dashboard link actions use the shared Button link variant. |
| Menus, tooltips and popovers could exceed their available space. | Shared overlays use Radix collision padding and available-size limits. Menu and select choices use the touch target token. The workspace breadcrumb exposes its current page. Existing sidebar and mobile drawer continue through WorkspaceFrame. |

The customer and visit workflows are under `/sessions` and `/sessions/create` in this repository. The other entry points affected by the shared changes include `/dashboard`, `/catalogue`, its product detail editor, the session estimate worksheet, `/settings`, `/onboarding`, `/design-studio/editor/[id]`, `/demo/selection` and customer share routes under `/session`. Existing routing and permission checks are used.

## Files changed

- Shared UI in `components/ui`: `badge.tsx`, `button.tsx`, `card.tsx`, `checkbox.tsx`, `dialog.tsx`, `dropdown-menu.tsx`, `input.tsx`, `option-select.tsx`, `popover.tsx`, `select.tsx`, `skeleton.tsx`, `switch.tsx`, `table.tsx`, `tabs.tsx`, `textarea.tsx` and `tooltip.tsx`.
- New shared UI in `components/ui`: `confirm-dialog.tsx`, `form-control.ts`, `form-field.tsx`, `pagination.tsx` and `radio.tsx`.
- Shell and feedback in `components/app`: `toast.tsx`, `workspace-feedback.tsx` and `workspace-frame.tsx`.
- Screens and features: `app/(workspace)/dashboard/page.tsx`, `components/catalogue/catalogue-workspace.tsx`, `components/design-studio/design-editor.tsx`, `components/onboarding/showroom-profile-step.tsx`, `components/products/product-form-dialog.tsx`, `components/session/collaborative-session-view.tsx`, `components/session/share-button.tsx`, `components/session/share-selection-button.tsx`, `components/sessions/estimate-worksheet.tsx`, `components/sessions/session-create-workspace.tsx`, `components/sessions/sessions-dashboard.tsx` and `components/vendor/vendor-settings.tsx`.
- Browser tests and fixture: `tests/components.e2e.spec.ts`, `playwright.components.config.ts`, `app/component-test/page.tsx`, `app/component-test/fixture.tsx`, and test build isolation in `next.config.ts` and `tsconfig.json`.

No source files were removed. Duplicate field markup, skeleton rendering, confirmation layouts, status chip styling and pagination markup were removed from their former call sites. The working tree already contained responsive design changes before Task 07. The baseline includes those changes.

## Before and after

Chrome captures of the public customer selection flow use the same viewport and sample data. A separate selection-layout edit arrived while browser verification was running. The paired captures isolate the component standardisation pass, and the updated comparison test uses the current product chooser.

| Width | Before | After |
| --- | --- | --- |
| 320px | [Before](before/selection-320.png) | [After](after/selection-320.png) |
| 768px | [Before](before/selection-768.png) | [After](after/selection-768.png) |
| 1440px | [Before](before/selection-1440.png) | [After](after/selection-1440.png) |

## Verification

- TypeScript passed. ESLint reported zero errors and four warnings in the current working tree. `git diff --check` passed.
- All 16 catalogue unit tests and seven Design Studio unit tests passed.
- All 15 component Playwright checks passed. The selection and fixture layouts were checked at 320, 360, 390, 430, 480, 481, 768, 1024, 1025, 1280 and 1440px. Keyboard checks cover comparison scrolling, cancel-first confirmation, focus return, menus, selects, radio groups, checkboxes, switches, tabs and pagination.
- All six Design Studio workflow tests passed, including the nine reference-image comparisons. The separate performance run passed its desktop profile. Its tablet profile timed out waiting for the kitchen canvas, and the run ended before subsequent profiles.
- The Estimates suite stopped at fixture setup because the disposable local Supabase connection was missing. The Catalogue browser suite could not start its default Next.js server while the existing dev server held that build lock. It also requires a separately configured disposable Supabase project.

## Remaining coverage

Some dense worksheet, catalogue preview and customer-facing layouts still use local presentation classes. Interactive product layouts retain their specialised image and selection treatments. Browser device emulation exercises viewport dimensions, while the physical mobile keyboard and touch behavior need a device check. The before-and-after captures cover the public selection page. Authenticated routes and dark-theme pages require their own visual verification.
