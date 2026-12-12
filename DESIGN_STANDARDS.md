# Vizora design standards

Use [revamp_v1.html](design/revamp_v1.html) as the visual reference for workspace screens. Keep the pale canvas, white surfaces, warm brown accent, restrained borders, compact navigation and clear hierarchy. Use the breakpoint contract in this document for the live app.

## Stylesheet ownership

| File | Responsibility |
| --- | --- |
| [tokens.css](app/tokens.css) | Canonical colours, surfaces, type, spacing, shape, shadows, widths, layer order, motion, safe areas and theme overrides. Existing names such as `--bg-page` are compatibility aliases. |
| [globals.css](app/globals.css) | The root CSS entry point, Tailwind and shadcn theme bindings, foundations, accessible interaction defaults and shared component classes. It imports tokens, then desktop and smaller-screen rules in the Tailwind components layer. |
| [desktop.css](app/desktop.css) | Workspace sidebar and rail, desktop page density and multi-column layout defaults. |
| [mobile.css](app/mobile.css) | Tablet and mobile layout values, drawer navigation, compact header controls, touch sizing and smaller-screen content priorities. |
| Co-located CSS modules | Component-specific details, state styling and intrinsic container queries. Use shared tokens inside modules. |

The root layout provides `vizora-responsive` on the document element, so Radix portals inherit the same values as their page. Existing shadcn component props, variants, focus behavior and utility overrides remain available. Keep the Tailwind components layer below utilities.

## Viewport contract

| Range | Navigation | Layout |
| --- | --- | --- |
| Mobile, below 481px | Header trigger opens the navigation drawer. Icon-only actions retain accessible names. | Single-column forms and product grids. Dashboard sections stack and metrics use two compact columns. |
| Tablet, 481px to below 1025px | Drawer navigation preserves content width. | Two-column product grids and short paired fields. Dashboard sections stack. |
| Desktop, 1025px and wider | Persistent sidebar with a collapsible icon rail. | Multi-column forms, product grids and dashboard sections. Use bounded containers on wide screens. |

In Tailwind markup, use `desktop:` for the desktop band and `touch-layout:` for tablet and mobile. In CSS, use `(width < 481px)`, `(481px <= width < 1025px)` and `(width >= 1025px)` for exclusive bands. Shared tablet and mobile rules use `(width < 1025px)`. Keep the workspace drawer's JavaScript query in [use-mobile.ts](hooks/use-mobile.ts) in sync. Use container queries for local fit, such as the available space inside a panel. Some legacy Tailwind breakpoints and marketing compositions still follow their existing layout. Migrate them when those surfaces are next touched.

## Reusable patterns

| Surface | Standard |
| --- | --- |
| Shell, sidebar and header | Use `WorkspaceFrame`. Use the shared header inset, sidebar dimensions and stacking tokens. Keep long breadcrumb names truncatable and expose full action names to assistive technology. |
| Page and sections | Use `vizora-page` for a centered bounded page, or `vizora-page-gutter` for a full-width section. Use `--vizora-section-gap` for repeated sections and `--vizora-page-limit` when a specific tokenized width is needed. |
| Forms | Use `vizora-form-grid` and `vizora-form-wide` with labeled shadcn inputs. Tablet can pair short fields. Mobile fields stack and shared input text is 16px on smaller screens. Keep labels above controls. |
| Products | Use `vizora-product-grid` with existing Card and Button variants. Keep a stable image ratio, allow long product names to wrap, and provide text for product actions. Embedded editors may adapt to their container width. |
| Tables and comparison | Use `Table` or `vizora-table-scroll`. For data that reads naturally one record at a time, set `stackOnTouch` and give each `TableCell` a label. Keep wide data and product comparisons in a named, keyboard-focusable scroll region. Preserve table semantics and scroll the region horizontally where needed. Use `vizora-priority-secondary` only for low-priority metadata available elsewhere. |
| Dashboard | Use the shared metric, overview and detail grid variables with existing Card components. Keep KPI values and primary actions visible in compact views. |
| Dialogs and drawers | Use shadcn Dialog or Sheet, with headings, focus restoration and accessible close controls. Dialog surfaces are viewport-bounded and scroll internally. Use drawers for navigation and longer contextual flows where appropriate. |
| Touch and sticky actions | Use `vizora-touch` for standalone touch controls and reserve 44px targets in primary touch navigation. Use `vizora-action-bar` for sticky action groups. When fixing a bar to the viewport, reserve equivalent space in the scrolling content. |

Use `minmax(0, 1fr)` for flexible columns and `min-inline-size: 0` on shrinkable children. Keep overflow local to tables, comparisons and intentional carousels. Place primary actions in normal document flow when a persistent bar adds no value.

Use the existing Button `compact` and `chip` sizes for dense toolbar actions. They retain desktop density and grow to the shared touch target below 1025px. Use `FilterPill` for pressed-state filters and `EmptyState` with `compact` inside data panels.

## Tokens and review

1. Search [tokens.css](app/tokens.css) and the shared patterns before introducing a value. Use a semantic token or alias instead of duplicating a palette, shell dimension, spacing scale or breakpoint.
2. Add a token when a value needs a shared meaning. Name it for its role, give it a light default, and add a dark override when the semantic colour needs one. Expose it through `@theme inline` only if a Tailwind utility is needed. Use a distinct backing name when that utility has the same name as a CSS compatibility alias.
3. Put differences in density or placement in the responsive stylesheets. Keep brand, colour and type identity in tokens. Use CSS Modules for details specific to one component. Keep JavaScript style properties for runtime values such as chart heights or image coordinates.
4. Check the page at 480/481px and 1024/1025px, a narrow mobile viewport and a wide desktop. Verify keyboard access, dialog and drawer behavior, readable labels and local scrolling. Check both workspace themes when changing colour tokens.

Migrate existing routes incrementally. Preserve their behavior and APIs. Avoid creating a second theme or a page-local copy of the token system.

## Typography

Use the shared type roles from [tokens.css](app/tokens.css), exposed as Tailwind utilities in [globals.css](app/globals.css). The sizes below are in CSS pixels at the default root size. Tokens use rem so browser text preferences carry through to every viewport, including portaled dialogs and menus.

| Role | Utility | Desktop | Tablet | Mobile | Line height | Typical weight |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Display | `text-display` | 40 | 36 | 32 | 1.20 | 600 |
| Page title | `text-h1` | 32 | 30 | 28 | 1.20 | 600 |
| Section heading | `text-h2` | 26 | 24 | 24 | 1.25 | 600 |
| Subsection heading | `text-h3` | 21 | 20 | 20 | 1.25 | 600 |
| Card heading | `text-h4` | 18 | 18 | 18 | 1.30 | 600 |
| Lead text | `text-reading-lg` | 17 | 17 | 17 | 1.50 | 400 |
| Body | `text-reading` | 15 | 15 | 16 | 1.50 | 400 |
| Compact body and table data | `text-detail` | 14 | 14 | 14 | 1.50 | 400 |
| Form and navigation label | `text-label` | 14 | 14 | 14 | 1.40 | 500 |
| Button | `text-action` | 14 | 14 | 14 | 1.40 | 600 |
| Input and select trigger | `vizora-control` | 15 | 16 | 16 | 1.40 | 400 |
| Caption and column header | `text-caption` | 13 | 13 | 13 | 1.45 | 400–500 |
| Nonessential metadata | `text-micro` | 12 | 12 | 12 | 1.45 | 400 |

- Mobile is below 481px, tablet is 481px to below 1025px, and desktop starts at 1025px. Heading sizes step at the band boundaries. Body copy increases on mobile, and labels, actions and data keep predictable sizes.
- Use heading tags for document structure and utility classes for visual roles. Let titles and product names wrap, and give flexible children enough room to shrink. Use the existing stacked table and local scroll patterns for data that needs more width.
- Use 400 for reading, 500 for labels or secondary emphasis, and 600 for headings, actions and key values. Reserve 700 for exceptional emphasis. The existing application, workspace and editorial font families carry through the scale.
- Use readable detail or body text for descriptions, helper copy, form errors and decision-related values. Captions suit table headers and secondary context. The 12px micro role is reserved for nonessential chart ticks and similar peripheral metadata.
- Marketing display compositions, illustrative mock interfaces and fixed-format PDFs have their own display typography. Use the shared reading and control roles for live marketing copy and actions.

## Spacing and layout density

The shared scale uses 4px steps at the default root font size. Use the corresponding Tailwind spacing utilities for literal values such as `gap-3` or `p-4`. Use semantic variables when an inset or gap changes by viewport or density.

| Token in `tokens.css` | CSS px | Use |
| --- | ---: | --- |
| `--vizora-space-1` | 4 | Title and description, label and input, helper and error text |
| `--vizora-space-2` | 8 | Related controls and inline gaps |
| `--vizora-space-3` | 12 | Tight cards and dense grids |
| `--vizora-space-4` | 16 | Standard component spacing |
| `--vizora-space-5` | 20 | Content grouping |
| `--vizora-space-6` | 24 | Section spacing |
| `--vizora-space-8` | 32 | Major section breaks |
| `--vizora-space-10` | 40 | Large layout separation |
| `--vizora-space-12` | 48 | Page-level separation |
| `--vizora-space-16` | 64 | Exceptional separation |

| Default layout | Mobile | Tablet | Desktop |
| --- | ---: | ---: | ---: |
| Page gutter | 16 | 20 | 24 |
| Page top / bottom | 16 / 32 | 20 / 32 | 24 / 40 |
| Section gap | 20 | 24 | 24 |
| Grid gap | 12 | 16 | 16 |
| Card padding | 16 | 16 | 20 |
| Dialog padding | 16 | 20 | 24 |

- **Comfortable.** Apply `vizora-density-comfortable` to onboarding, selection and primary forms. Sections use 32px and form rows use 20px. On mobile they use 24px and 16px respectively.
- **Default.** Inherit the page values for the dashboard, catalogue, customer sessions and general workspace screens. Form rows use 16px.
- **Compact.** Scope `vizora-density-compact` to administration, settings and dense data. It uses 16px section spacing, 12px grid gaps, card insets and form rows, and 4px block padding in desktop table cells. Keep default buttons at least 44px tall and keep the existing larger touch sizes for compact toolbar actions.

Pair `vizora-page` with `vizora-page-flow` on document-style screens. Use `vizora-page-heading` for titles and wrapping actions in full-height workspaces. Keep the same gutter on headers and content. Bound reading and selection surfaces with `--vizora-page-limit`, and use the selection grid for one, two or three columns across the viewport bands. Use container queries inside split panels where the panel width determines fit.

Use the shared card inset for card headers, body and footer. Keep the title and description 4px apart. Forms use one column on mobile and pair related short fields where there is enough room. Dialogs use the shared inset for headers and content and reserve room for the close control. Long editing dialogs and task drawers should keep the action footer visible while the body scrolls. Use full viewport width for detail drawers on mobile and the shared detail width on tablet and desktop. Comparison tables scroll within their named region. Stacked touch data keeps labels with values.
