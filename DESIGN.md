---
version: alpha
name: Vizora premium retail catalog interface
description: Adapted from the supplied reference into a fabrication and interiors catalog workflow. The system now uses a Myntra-like premium retail canvas: pale neutral app background, crisp white work surfaces, sharp geometry, product-first composition, restrained ink typography, and a warm pink/coral action accent. It must not use BMW names, logos, licensed fonts, automotive imagery, or a black motorsport canvas.
---

# Vizora UI Guidelines

Use [DESIGN_STANDARDS.md](DESIGN_STANDARDS.md) for the current reference, shared tokens and responsive implementation rules.

Implementation note: Adapted for Vizora; no BMW trademarked assets.

## Design Intent

Vizora should feel like a high-end product catalog and showroom assistant: fast, visual, precise, and calm. The interface is operational, not decorative. Energy comes from product photography, material closeups, fabrication details, finishes, joinery, stone, wood, metal, and completed interior shots.

# Vizora — design.md

UI spec for the catalogue experience: items list, search, filters, selection, sharing. Built on Next.js (App Router) + Tailwind + shadcn/ui.

## 1. Design principles

1. **Replace the physical catalogue, not the showroom.** The core jobs are: find an item fast, compare a few, mark what gets quoted, share that selection. Every screen serves one of these. If a feature doesn't, cut it.
2. **Selection is the product.** Browsing is a means. The "selection" (shortlist) must be visible and reachable from every screen at all times.
3. **Mobile first.** Customers open shared links on phones (WhatsApp). Vendors may use tablets/desktop in the showroom. Design for 360px width first.
4. **Fast on bad networks.** Skeleton loading, lazy images, small thumbnails, paginated or virtualised lists.
5. **Low-literacy-friendly.** Big tap targets (min 44px), clear icons with labels, minimal jargon. Hindi/regional language support must be possible without relayout (avoid fixed-width labels).

## 2. shadcn/ui setup

```bash
npx shadcn@latest init
npx shadcn@latest add button input badge card separator skeleton \
  command popover dialog sheet drawer tabs toggle-group checkbox \
  select slider scroll-area tooltip sonner dropdown-menu \
  pagination avatar textarea label
```

Extra libs: `lucide-react` (icons), `@tanstack/react-query` (data), `nuqs` (URL-synced filter state), `@tanstack/react-virtual` (only if lists exceed ~200 items), `use-debounce`.

## 3. Design tokens

Use shadcn CSS variables in `globals.css`; only override what's needed.

| Token | Guidance |
|---|---|
| `--radius` | `0.625rem` (slightly rounded, product feels modern but not playful) |
| `--primary` | One brand colour. Used only for primary actions and selected state |
| `--muted` | Card backgrounds, skeletons |
| `--destructive` | Remove-from-selection, delete |
| Font | Inter or Geist; fallback `system-ui`. Add Noto Sans Devanagari if Hindi is planned |
| Spacing | 4px base scale; card gap `gap-4`, page padding `px-4 md:px-6` |

Rule: product images are the visual hero. UI chrome stays neutral (grays) so item colours (laminates, fabrics, finishes) aren't distorted by surrounding colours.

## 4. Information architecture

```
/                         Landing
/app                      Vendor dashboard
/app/catalogues           Catalogue list
/app/catalogues/[id]      Catalogue (items list, search, filters)  <- main screen
/app/catalogues/[id]/items/[itemId]   Item detail (also a Dialog from the list)
/s/[shareId]              Customer view of a shared catalogue/selection
/s/[shareId]/selection    Customer's selection summary
```

## 5. Core screen: Catalogue (items list)

### 5.1 Layout

**Desktop (≥1024px)**

```
┌────────────────────────────────────────────────────────────┐
│ Header: logo · catalogue name · Selection (3) · Share      │
├────────────────────────────────────────────────────────────┤
│ Search bar (full width)            [Grid|List]  [Sort ▾]   │
│ Active filter chips: Walnut ✕  Matte ✕        Clear all    │
├───────────────┬────────────────────────────────────────────┤
│ Filters       │  Items grid (3–4 columns)                  │
│ (sidebar,     │                                            │
│  sticky)      │                                            │
│               │  Pagination / infinite scroll              │
└───────────────┴────────────────────────────────────────────┘
```

**Mobile (<768px)**

```
┌──────────────────────────┐
│ Header  logo     Selection│
├──────────────────────────┤
│ [ Search items…       ]  │
│ [Filters (2)] [Sort ▾] ▦ │  <- sticky under header
│ chips (horizontal scroll)│
├──────────────────────────┤
│ Items grid (2 columns)   │
│                          │
└──────────────────────────┘
 [ Selection bar (sticky bottom): 3 items · Review ]
```

Breakpoints: 2 cols (`<640`), 3 cols (`≥768`), 4 cols (`≥1280`) with the sidebar. Sidebar hidden below `lg`; filters move into a `Sheet` (side="bottom" on mobile).

### 5.2 Components map

| UI piece | shadcn component | Notes |
|---|---|---|
| Search input | `Input` + `Command` (optional suggestions) | Debounced 250ms, URL-synced `?q=` |
| Filter panel (desktop) | `Card` + `Checkbox`, `ToggleGroup`, `Slider`, `Select` | Sticky `top-20`, `ScrollArea` for long lists |
| Filter panel (mobile) | `Sheet` (bottom) | Footer with "Show N results" + "Reset" |
| Active filters | `Badge` (variant `secondary`) with ✕ button | Horizontal scroll on mobile |
| View toggle | `ToggleGroup` (type="single") | Grid / List icons, persisted in localStorage |
| Sort | `Select` | Relevance, Newest, Price low→high, Price high→low |
| Item card | `Card` | See 5.3 |
| Item quick view | `Dialog` (desktop) / `Drawer` (mobile) | Opens on card click without losing scroll position |
| Selection tray | `Sheet` (right on desktop, bottom on mobile) | See section 7 |
| Toasts | `sonner` | "Added to selection" with Undo action |
| Loading | `Skeleton` | Match card dimensions exactly (no layout shift) |
| Pagination | `Pagination` | Use infinite scroll only after pagination works |

### 5.3 Item card

```
┌──────────────────────┐
│  [ image 4:3 ]       │  <- next/image, lazy, blur placeholder
│            ☐ select  │  <- Checkbox overlay top-right (44px hit area)
├──────────────────────┤
│ Item name (1 line)   │
│ Code · Brand         │  <- muted, text-xs
│ [Matte] [Walnut]     │  <- up to 2 Badges, "+2" overflow
│ ₹1,250 / sheet       │  <- optional, vendor can hide price
└──────────────────────┘
```

Rules:
- Name truncates to 1 line (`truncate`), full name in the detail view.
- Whole card is clickable (opens quick view); the checkbox stops propagation.
- Selected state: `ring-2 ring-primary` plus a filled check badge. Never colour alone — the check icon carries meaning too (accessibility).
- Image fallback: neutral muted block with item-type icon.
- List view variant: horizontal card, 96px thumbnail left, attributes inline, checkbox right.

### 5.4 Search behaviour

- Search matches: name, item code, brand, tags, attribute values (colour, finish, type).
- Debounce 250ms; show inline spinner inside the input (`Loader2`) while fetching.
- `Cmd/Ctrl+K` focuses search on desktop.
- Clear button (✕) appears when non-empty.
- Zero results: empty state with the query echoed, a "Clear filters" button, and suggested removal of the most restrictive active filter.
- Recent searches: skip for v1. Add only if vendors ask.
- Typo tolerance: start with Postgres `pg_trgm` or Meilisearch/Typesense if catalogues grow past a few thousand items. Plain `ILIKE` is enough for v1.

### 5.5 Filters

Filter types are driven by **attribute definitions per catalogue**, not hard-coded. A fabrication vendor and an interior vendor have different attributes.

| Attribute type | Control |
|---|---|
| Single choice, ≤5 options (finish: matte/gloss) | `ToggleGroup` |
| Multi choice (colour, brand, material) | `Checkbox` list, with count per option |
| Colour | Swatch buttons (circle, 32px) + label on hover/long-press |
| Range (price, thickness) | `Slider` with two thumbs + numeric inputs |
| Category tree | Collapsible list (`Accordion` if added) |

Behaviour:
- Desktop: filters apply instantly.
- Mobile: filters apply on "Show N results" (avoids re-fetching on every tap).
- Show result counts next to options; disable options that would return 0.
- All filter state lives in the URL (via `nuqs`) so a filtered view can be shared and the back button works.

## 6. Item detail (quick view)

- Left/top: image gallery (swipeable on mobile), thumbnails below.
- Right/bottom: name, code, brand, attribute table, description, price (if shown).
- Primary action: **Add to selection** (full-width `Button` on mobile).
- Secondary: **Add note** (`Textarea`, saved against this item in the selection — this is the "workflow continuation" hook).
- Prev/next arrows to move through the filtered list without closing the dialog.

## 7. Selection (shortlist) — the key feature

Persistent entry points:
- Header button with count `Badge`.
- Sticky bottom bar on mobile once ≥1 item is selected.

Selection tray (`Sheet`):
- List of selected items: thumbnail, name, per-item note field, remove button.
- Two statuses per item (vendor + customer both see them): `Shortlisted` → `Confirmed for quote`. Use `ToggleGroup` or `Select`. This directly supports the "confirm what gets quoted" step.
- Footer actions: **Share selection** (generates link, copy + WhatsApp button), **Clear all** (with `AlertDialog` confirm).
- Empty state: one line explaining what selection is, plus "Browse items".

Sharing:
- `Dialog` with link input + Copy button + "Share on WhatsApp" (`https://wa.me/?text=`).
- Show who has access (view only vs can comment) — keep to two modes for v1.

## 8. States checklist (every list/screen must handle)

| State | Treatment |
|---|---|
| Loading | `Skeleton` cards, same count as page size |
| Empty catalogue (vendor) | Illustration-free empty state, "Add your first item" `Button`, bulk upload hint |
| No search results | See 5.4 |
| Error | Inline `Alert` with Retry; never a blank page |
| Offline / slow | Keep already loaded items visible, show subtle banner |
| Image failed | Fallback block |
| Long names / many badges | Truncate + overflow count |

## 9. Accessibility

- All icon-only buttons need `aria-label`.
- Cards: use a real `<button>` or `<a>` for the click target, not a `div` with onClick.
- Focus is trapped in `Dialog`/`Sheet` (shadcn/Radix handles this; don't override).
- Colour swatches need text labels or `aria-label`, not just colour.
- Contrast ≥ 4.5:1 for text. Check muted text on muted backgrounds.
- Respect `prefers-reduced-motion`.

## 10. Suggested file structure

```
components/
  catalogue/
    CatalogueHeader.tsx
    SearchBar.tsx
    FilterPanel.tsx          // desktop sidebar
    FilterSheet.tsx          // mobile
    FilterControls/          // one file per attribute type
    ActiveFilters.tsx
    ItemGrid.tsx
    ItemCard.tsx
    ItemCardSkeleton.tsx
    ItemQuickView.tsx
    ViewToggle.tsx
    SortSelect.tsx
  selection/
    SelectionButton.tsx
    SelectionTray.tsx
    SelectionBar.tsx         // mobile sticky bar
    ShareDialog.tsx
  ui/                        // shadcn generated
lib/
  filters.ts                 // parse/serialise filter state
  selection-store.ts         // zustand or context
hooks/
  useCatalogueQuery.ts
  useSelection.ts
```

## 11. Data shapes (reference)

```ts
type AttributeDef = {
  key: string;            // "finish"
  label: string;          // "Finish"
  type: "single" | "multi" | "color" | "range";
  options?: { value: string; label: string; hex?: string }[];
  unit?: string;
};

type Item = {
  id: string;
  catalogueId: string;
  name: string;
  code?: string;
  brand?: string;
  images: string[];
  price?: { amount: number; unit: string; visible: boolean };
  attributes: Record<string, string | string[] | number>;
};

type SelectionEntry = {
  itemId: string;
  status: "shortlisted" | "confirmed";
  note?: string;
  addedBy: "vendor" | "customer";
};
```

## 12. Build order

1. `ItemCard` + `ItemGrid` with static data and skeletons.
2. `SearchBar` with URL state.
3. Filters (start with 2 attribute types: multi-choice and colour).
4. Selection store + `SelectionTray` (local state only).
5. Quick view `Dialog`/`Drawer`.
6. Share link + customer view `/s/[shareId]`.
7. List view toggle, sort, pagination polish.

Cut for v1: recent searches, saved filters, comparison table, multi-language, virtualisation.

## 13. Open questions (answer with vendor input, not guesses)

- Do vendors hide prices from customers by default?
- Roughly how many items per catalogue (50, 500, 5,000)? This decides search tech and pagination vs virtualisation.
- Do customers need to log in to add notes, or is a name-only entry enough?
- Which attributes do vendors actually filter by when talking to a customer in the showroom?