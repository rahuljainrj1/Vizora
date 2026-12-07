"use client";

/* eslint-disable @next/next/no-img-element */

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronDown, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { cloneElement, isValidElement, useEffect, useId, useMemo, useState, type CSSProperties } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { productHexPattern, readProductColour } from "@/lib/product-colour";
import { cn } from "@/lib/utils";
import type { Category, ProductImage, ProductWithImages } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

// Exact values from the Vizora mockup's :root.
// Dialog and popover content render in a portal outside the page wrapper,
// so these are applied directly on DialogContent and PopoverContent via `style`.
const vizoraTokens = {
  "--bg-surface": "#ffffff",
  "--bg-page": "#f7f6f8",
  "--bg-sidebar": "#fdfcfe",
  "--bg-kpi": "#f8f6f8",
  "--bg-chip": "#f7f7f7",
  "--bg-action-chip": "#f8f8f8",
  "--bg-row-selected": "#fafafa",
  "--ink-primary": "#111111",
  "--ink-dashboard": "#151515",
  "--ink-secondary": "#777777",
  "--ink-muted": "#999999",
  "--border-card": "#e6e6e6",
  "--border-rule": "#eeeeee",
  "--border-input": "#dddddd",
  "--accent-tan": "#957053",
  "--btn-dark": "#141414",
  "--btn-dark-hover": "#2a2a2a",
  "--status-lost-bg": "#fde8e8",
  "--status-lost-ink": "#b04a4a",
} as CSSProperties;

const controlBase = "w-full rounded-[9px] border border-[var(--border-input)] bg-[var(--bg-surface)] px-[11px] text-[13px] text-[var(--ink-primary)] shadow-none outline-none transition-colors duration-150 placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)] focus-visible:ring-0 motion-reduce:transition-none";
const inputClass = `${controlBase} h-[35px] min-h-0 py-2`;
const nameInputClass = `${controlBase} h-10 min-h-0 py-2 text-[15px] font-semibold`;
const textareaClass = `${controlBase} min-h-[84px] py-2 resize-y`;

const btnBase = "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent-tan)] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none";
const btnPrimary = `${btnBase} bg-[var(--btn-dark)] text-white hover:bg-[var(--btn-dark-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const btnChip = "inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border-card)] bg-[var(--bg-action-chip)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-input)] hover:bg-[var(--bg-chip)] focus-visible:outline-2 focus-visible:outline-[var(--accent-tan)] disabled:pointer-events-none disabled:opacity-50";
const iconBtn = "inline-flex size-[30px] shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-tan)] motion-reduce:transition-none";

const formSchema = z.object({
  sku: z.string().trim(),
  name: z.string().trim().min(1, "Product name is required"),
  categoryId: z.string().optional(),
  newCategoryName: z.string().trim().optional(),
  materialType: z.string().trim().optional(),
  finishColor: z.string().trim().optional(),
  colourName: z.string().trim().max(120),
  colourHex: z.string().trim().refine(value => !value || productHexPattern.test(value), "Enter a hex code such as #B88A60."),
  description: z.string().trim().optional(),
  tagsText: z.string().trim().optional(),
  featured: z.boolean(),
  options: z.array(
    z.object({
      label: z.string().trim().optional(),
      sku: z.string().trim().max(500).optional(),
      finishColor: z.string().trim().optional(),
      imageId: z.string().optional(),
      linkedProductId: z.string().optional(),
    }),
  ),
});

export type ProductOptionPayload = {
  sku?: string;
  label?: string;
  finishColor?: string;
  imageId?: string | null;
  linkedProductId?: string | null;
};

export type ProductFormPayload = {
  sku: string;
  name: string;
  categoryId: string | null;
  newCategoryName?: string;
  materialType?: string;
  finishColor?: string;
  colourName?: string;
  colourHex?: string;
  description?: string;
  tags: string[];
  featured: boolean;
  options: ProductOptionPayload[];
};

type ProductFormValues = z.infer<typeof formSchema>;

export function ProductFormDialog({
  open,
  product,
  categories,
  busy,
  onOpenChange,
  onSubmit,
  error,
  onCloseAutoFocus,
}: {
  open: boolean;
  product: ProductWithImages | null;
  categories: Pick<Category, "id" | "name">[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: ProductFormPayload, files: File[]) => Promise<void>;
  error?: string;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const uploadId = useId();
  const previews = useMemo(
    () =>
      files.map((file) => ({
        name: file.name,
        url: URL.createObjectURL(file),
      })),
    [files],
  );

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(formSchema.refine(values => !!product || !!values.sku, { path: ["sku"], message: "SKU is required" })),
    defaultValues: {
      sku: "",
      name: "",
      categoryId: "",
      newCategoryName: "",
      materialType: "",
      finishColor: "",
      colourName: "",
      colourHex: "",
      description: "",
      tagsText: "",
      featured: false,
      options: [],
    },
  });
  const optionFields = useFieldArray({
    control: form.control,
    name: "options",
  });
  const featured = useWatch({
    control: form.control,
    name: "featured",
  });
  const watchedCategoryId = useWatch({
    control: form.control,
    name: "categoryId",
  });
  const watchedNewCategoryName = useWatch({
    control: form.control,
    name: "newCategoryName",
  });
  const colourHex = useWatch({ control: form.control, name: "colourHex" });
  const validHex = productHexPattern.test(colourHex.trim()) ? colourHex.trim() : "";
  const watchedOptions = useWatch({
    control: form.control,
    name: "options",
  });

  useEffect(() => {
    if (!open) return;
    const colour = readProductColour(product?.catalogue_attributes);
    form.reset({
      sku: product?.sku ?? "",
      name: product?.name ?? "",
      categoryId: product?.category_id ?? "",
      newCategoryName: "",
      materialType: product?.material_type ?? "",
      finishColor: product?.finish_color ?? "",
      colourName: colour.name,
      colourHex: colour.hex,
      description: product?.description ?? "",
      tagsText: product?.tags.join(", ") ?? "",
      featured: product?.featured ?? false,
      options:
        product?.options.map((option) => ({
          label: option.label,
          sku: option.sku ?? "",
          finishColor: option.finish_color ?? "",
          imageId: option.image_id ?? "",
          linkedProductId: option.linked_product_id ?? "",
        })) ?? [],
    });
  }, [form, open, product]);

  useEffect(
    () => () => {
      previews.forEach((preview) => URL.revokeObjectURL(preview.url));
    },
    [previews],
  );

  async function submit(values: ProductFormValues) {
    await onSubmit(
      {
        sku: values.sku,
        name: values.name,
        categoryId: values.categoryId || null,
        newCategoryName: values.newCategoryName || undefined,
        materialType: values.materialType,
        finishColor: values.finishColor,
        colourName: values.colourName,
        colourHex: values.colourHex,
        description: values.description,
        tags:
          values.tagsText
            ?.split(",")
            .map((tag) => tag.trim())
            .filter(Boolean) ?? [],
        featured: values.featured,
        options: values.options
          .map((option) => ({
            label: option.label?.trim() || option.finishColor?.trim(),
            sku: option.sku?.trim(),
            finishColor: option.finishColor?.trim(),
            imageId: option.imageId || null,
            linkedProductId: option.linkedProductId || null,
          }))
          .filter((option) => option.label),
      },
      files,
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        style={vizoraTokens}
        className="flex max-w-4xl flex-col gap-0 overflow-hidden rounded-[16px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-0 text-[13px] leading-[1.45] text-[var(--ink-dashboard)] shadow-[0_20px_50px_rgba(17,17,17,0.14)] max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="shrink-0 gap-1 px-6 pt-5 pb-4 text-left">
          <DialogTitle className="text-base font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">{product ? "Edit product" : "Add product"}</DialogTitle>
          <DialogDescription className="text-xs text-[var(--ink-secondary)]">{product ? product.name : "Product name and SKU are required."}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={form.handleSubmit(submit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="grid @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              {/* Primary column: identity first, appearance second, optional last. */}
              <div className="grid min-w-0 content-start gap-7 px-6 pt-2 pb-6">
                <Group title="Product">
                  <Field label="Product name" error={form.formState.errors.name?.message}>
                    <Input {...form.register("name")} required placeholder="e.g. Fluted stone panel" className={nameInputClass} />
                  </Field>
                  <div className="grid gap-3.5 md:grid-cols-2">
                    <Field label="SKU" error={form.formState.errors.sku?.message}>
                      <Input {...form.register("sku")} required={!product} placeholder="e.g. STONE-042" autoComplete="off" className={inputClass} />
                    </Field>

                    <CategoryPicker
                      categories={categories}
                      categoryId={watchedCategoryId ?? ""}
                      newCategoryName={watchedNewCategoryName ?? ""}
                      onExistingCategory={(categoryId) => {
                        form.setValue("categoryId", categoryId, { shouldDirty: true });
                        form.setValue("newCategoryName", "", { shouldDirty: true });
                      }}
                      onNewCategory={(categoryName) => {
                        form.setValue("categoryId", "", { shouldDirty: true });
                        form.setValue("newCategoryName", categoryName, { shouldDirty: true });
                      }}
                    />
                  </div>
                </Group>

                <Group title="Material & colour">
                  <div className="grid gap-3.5 md:grid-cols-2">
                    <Field label="Material">
                      <Input {...form.register("materialType")} placeholder="Veneer, stone, metal" className={inputClass} />
                    </Field>
                    <Field label="Finish">
                      <Input {...form.register("finishColor")} placeholder="e.g. Matte" className={inputClass} />
                    </Field>
                    <Field label="Colour name" error={form.formState.errors.colourName?.message}>
                      <Input {...form.register("colourName")} placeholder="e.g. Warm oak" maxLength={120} className={inputClass} />
                    </Field>
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Field label="Hex code" error={form.formState.errors.colourHex?.message}>
                          <Input {...form.register("colourHex")} placeholder="#B88A60" autoComplete="off" spellCheck={false} maxLength={7} className={cn(inputClass, "font-mono")} />
                        </Field>
                      </div>
                      <label className="relative grid size-[35px] shrink-0 place-items-center rounded-[9px] border border-[var(--border-input)] bg-[var(--bg-kpi)] focus-within:border-[var(--accent-tan)]"
                        style={validHex ? { backgroundColor: validHex } : undefined}>
                        {!validHex && <span aria-hidden="true" className="text-[11px] text-[var(--ink-muted)]">Hex</span>}
                        <input type="color" aria-label="Pick product colour" value={validHex || "#b88a60"}
                          onChange={event => form.setValue("colourHex", event.target.value.toUpperCase(), { shouldDirty: true, shouldValidate: true })}
                          className="absolute inset-0 size-full cursor-pointer opacity-0" />
                      </label>
                    </div>
                  </div>
                </Group>

                <div className="grid gap-3">
                  <Disclosure title="Description & tags">
                    <Field label="Description">
                      <Textarea
                        {...form.register("description")}
                        placeholder="Describe the material, finish, or intended use"
                        rows={4}
                        className={textareaClass}
                      />
                    </Field>
                    <div className="grid gap-1.5">
                      <Field label="Tags">
                        <Input
                          {...form.register("tagsText")}
                          placeholder="e.g. wall panel, kitchen"
                          aria-describedby="product-tags-help"
                          className={inputClass}
                        />
                      </Field>
                      <span id="product-tags-help" className="text-[11.5px] text-[var(--ink-muted)]">
                        Separate tags with commas.
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-[13px] font-medium text-[var(--ink-primary)]">Featured product</p>
                      <Switch
                        aria-label="Featured product"
                        checked={featured}
                        onCheckedChange={(checked) =>
                          form.setValue("featured", checked, { shouldDirty: true })
                        }
                      />
                    </div>
                  </Disclosure>

                  <Disclosure
                    title="Finish options"
                    defaultOpen={Boolean(product?.options.length)}
                    count={optionFields.fields.length}
                  >
                    {optionFields.fields.length ? (
                      <div className="grid gap-3">
                        {optionFields.fields.map((field, index) => (
                          <div
                            key={field.id}
                            className="grid gap-3.5 rounded-[10px] bg-[var(--bg-kpi)] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-[13px] font-semibold text-[var(--ink-primary)]">Finish {index + 1}</p>
                              <button
                                type="button"
                                aria-label={`Remove finish ${index + 1}`}
                                className={iconBtn}
                                onClick={() => optionFields.remove(index)}
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </button>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <Field label="Display name">
                                <Input
                                  {...form.register(`options.${index}.label`)}
                                  placeholder="Champagne gold"
                                  className={inputClass}
                                />
                              </Field>
                              <Field label="Variant SKU">
                                <Input {...form.register(`options.${index}.sku`)} maxLength={500} className={inputClass} />
                              </Field>
                              <Field label="Finish / color">
                                <Input
                                  {...form.register(`options.${index}.finishColor`)}
                                  placeholder="Brushed warm gold"
                                  className={inputClass}
                                />
                              </Field>
                            </div>
                            <ImageLinkPicker
                              images={product?.images ?? []}
                              value={watchedOptions?.[index]?.imageId ?? ""}
                              onChange={(imageId) =>
                                form.setValue(`options.${index}.imageId`, imageId, {
                                  shouldDirty: true,
                                })
                              }
                            />
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div>
                      <button
                        type="button"
                        className={btnChip}
                        onClick={() =>
                          optionFields.append({
                            label: "",
                            sku: "",
                            finishColor: "",
                            imageId: "",
                            linkedProductId: "",
                          })
                        }
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Add finish
                      </button>
                    </div>
                  </Disclosure>
                </div>
              </div>

              {/* Secondary column: a tinted pane replaces the card border. */}
              <aside aria-label="Photos" className="grid min-w-0 content-start gap-4 bg-[var(--bg-kpi)] px-6 pt-5 pb-6 @3xl:pt-2">
                <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">Photos</h3>
                <label
                  htmlFor={uploadId}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-input)] bg-[var(--bg-surface)] p-6 text-center transition-colors duration-150 hover:border-[var(--accent-tan)] focus-within:border-[var(--accent-tan)] motion-reduce:transition-none"
                >
                  <Upload className="mb-2 size-5 text-[var(--ink-secondary)]" aria-hidden="true" />
                  <span className="mb-1 text-[13px] font-semibold text-[var(--ink-primary)]">Choose photos</span>
                  <span className="text-xs text-[var(--ink-muted)]">You can add more than one.</span>
                  <input
                    id={uploadId}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={event => {
                      const added = Array.from(event.target.files ?? []);
                      setFiles(current => [...current, ...added]);
                      event.target.value = "";
                    }}
                  />
                </label>

                {previews.length ? (
                  <div className="grid gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                        {previews.length} new {previews.length === 1 ? "image" : "images"}
                      </p>
                      <button type="button" onClick={() => setFiles([])} className={btnChip}>
                        Clear selection
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {previews.map((preview, index) => (
                        <div
                          key={preview.url}
                          className={cn("relative overflow-hidden rounded-lg bg-[var(--bg-surface)]", index === 0 && "col-span-3")}
                        >
                          <img
                            src={preview.url}
                            alt={preview.name}
                            className={cn("w-full object-cover", index === 0 ? "aspect-[4/3]" : "aspect-square")}
                          />
                          {index === 0 && !product?.images.length && <span className="absolute bottom-2 left-2 inline-flex items-center rounded-3xl bg-[var(--bg-surface)] px-[9px] py-0.5 text-[11px] font-semibold text-[var(--ink-primary)]">Cover photo</span>}
                          <button
                            type="button"
                            aria-label={`Remove ${preview.name}`}
                            onClick={() =>
                              setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))
                            }
                            className={cn(iconBtn, "absolute top-1 right-1 bg-[var(--bg-surface)]/95 shadow-sm")}
                          >
                            <X className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {product?.images.length ? (
                  <div className="grid gap-2.5">
                    <p className="text-[12.5px] font-medium text-[var(--ink-primary)]">Existing images</p>
                    <div className="grid grid-cols-3 gap-2">
                      {product.images.map((image, index) => (
                        <figure key={image.id} className="overflow-hidden rounded-lg bg-[var(--bg-surface)]">
                          <img
                            src={image.public_url}
                            alt={image.alt_text ?? `Product image ${index + 1}`}
                            className="aspect-square w-full object-cover"
                          />
                          <figcaption className="px-2 py-1.5 text-[11.5px] text-[var(--ink-muted)]">
                            Image {index + 1}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                ) : null}
              </aside>
            </div>
          </div>

          {error && <p role="alert" className="mx-6 my-2 shrink-0 rounded-[9px] bg-[var(--status-lost-bg)] p-3 text-xs font-medium text-[var(--status-lost-ink)]">{error}</p>}
          <footer className="grid shrink-0 grid-cols-[auto_1fr] gap-2 border-t border-[var(--border-rule)] bg-[var(--bg-sidebar)] px-6 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:flex sm:justify-end">
            <button
              type="button"
              className={btnSecondary}
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimary} disabled={busy}>
              {busy ? "Saving…" : product ? "Save product" : "Create product"}
            </button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// A group is a heading plus spacing. No box, no rule: proximity does the grouping.
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid min-w-0 gap-3.5">
    <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</h3>
    {children}
  </section>;
}

// Optional content stays collapsed so the required fields stay the focus.
function Disclosure({ title, defaultOpen = false, count, children }: { title: string; defaultOpen?: boolean; count?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return <details className="group" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg py-1 text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-tan)] [&::-webkit-details-marker]:hidden">
      <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-[var(--ink-muted)] -rotate-90 transition-transform duration-150 group-open:rotate-0 motion-reduce:transition-none" />
      {title}
      {count ? <span className="rounded-full bg-[var(--bg-kpi)] px-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]">{count}</span> : null}
    </summary>
    <div className="grid gap-3.5 pt-3.5">{children}</div>
  </details>;
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const childProps = isValidElement(children)
    ? (children.props as Record<string, unknown>)
    : {};
  const describedBy =
    [childProps["aria-describedby"], error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        id: fieldId,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })
    : children;

  return (
    <div className="grid gap-[5px]">
      <Label htmlFor={fieldId} className="text-xs font-medium text-[var(--ink-secondary)]">{label}</Label>
      {control}
      {error ? (
        <span id={errorId} role="alert" className="text-xs text-[var(--status-lost-ink)]">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function CategoryPicker({
  categories,
  categoryId,
  newCategoryName,
  onExistingCategory,
  onNewCategory,
}: {
  categories: Pick<Category, "id" | "name">[];
  categoryId: string;
  newCategoryName: string;
  onExistingCategory: (categoryId: string) => void;
  onNewCategory: (categoryName: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const triggerId = useId();
  const normalizedQuery = query.trim().toLowerCase();
  const selectedCategory = categories.find((category) => category.id === categoryId);
  const selectedLabel =
    newCategoryName || selectedCategory?.name || "Uncategorized";
  const filteredCategories = normalizedQuery
    ? categories.filter((category) =>
        category.name.toLowerCase().includes(normalizedQuery),
      )
    : categories;
  const exactMatch = categories.some(
    (category) => category.name.toLowerCase() === normalizedQuery,
  );
  const canAdd = Boolean(query.trim()) && !exactMatch;

  return (
    <div className="grid gap-[5px]">
      <Label htmlFor={triggerId} className="text-xs font-medium text-[var(--ink-secondary)]">Category</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={triggerId}
            type="button"
            aria-expanded={open}
            className="flex h-[35px] w-full items-center justify-between gap-2 rounded-[9px] border border-[var(--border-input)] bg-[var(--bg-surface)] px-[11px] text-left text-[13px] text-[var(--ink-primary)] outline-none transition-colors duration-150 hover:border-[var(--ink-muted)] focus-visible:border-[var(--accent-tan)] motion-reduce:transition-none"
          >
            <span className="truncate">{selectedLabel}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 motion-reduce:transition-none",
                open ? "rotate-180" : "",
              )}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          style={vizoraTokens}
          className="w-[var(--radix-popover-trigger-width)] rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-2 text-[13px] shadow-[0_12px_32px_rgba(17,17,17,0.08)]"
        >
          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
            <Input
              aria-label="Search or add category"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search or add category"
              className={cn(inputClass, "h-[34px] rounded-[20px] pl-8 text-[12.5px]")}
            />
          </label>

          <div className="mt-2 grid max-h-64 gap-0.5 overflow-y-auto">
            <CategoryOption
              active={!categoryId && !newCategoryName}
              label="Uncategorized"
              onClick={() => {
                onExistingCategory("");
                setQuery("");
                setOpen(false);
              }}
            />
            {filteredCategories.map((category) => (
              <CategoryOption
                key={category.id}
                active={category.id === categoryId && !newCategoryName}
                label={category.name}
                onClick={() => {
                  onExistingCategory(category.id);
                  setQuery("");
                  setOpen(false);
                }}
              />
            ))}
            {canAdd ? (
              <button
                type="button"
                className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--bg-row-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-tan)] motion-reduce:transition-none"
                onClick={() => {
                  onNewCategory(query.trim());
                  setQuery("");
                  setOpen(false);
                }}
              >
                <Plus className="size-4 text-[var(--accent-tan)]" aria-hidden="true" />
                Add “{query.trim()}”
              </button>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {newCategoryName ? (
        <p className="text-[11.5px] text-[var(--ink-muted)]">
          New category will be created when this SKU is saved.
        </p>
      ) : null}
    </div>
  );
}

function CategoryOption({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 hover:bg-[var(--bg-row-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-tan)] motion-reduce:transition-none",
        active ? "bg-[var(--bg-kpi)] font-semibold text-[var(--ink-primary)]" : "font-medium text-[var(--ink-secondary)]",
      )}
      onClick={onClick}
    >
      <span className="truncate">{label}</span>
      {active ? <Check className="size-4 shrink-0 text-[var(--accent-tan)]" aria-hidden="true" /> : null}
    </button>
  );
}

function ImageLinkPicker({
  images,
  value,
  onChange,
}: {
  images: ProductImage[];
  value: string;
  onChange: (imageId: string) => void;
}) {
  const selectedIndex = images.findIndex((image) => image.id === value);

  if (!images.length) {
    return (
      <p className="text-xs leading-5 text-[var(--ink-secondary)]">
        Upload and save product images first, then reopen this SKU to attach a
        finish option to a specific image.
      </p>
    );
  }

  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs font-medium text-[var(--ink-secondary)]">Linked image</Label>
        {value ? (
          <button type="button" className={btnChip} onClick={() => onChange("")}>
            Clear image
          </button>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
        {images.map((image, index) => {
          const active = image.id === value;
          return (
            <button
              key={image.id}
              type="button"
              aria-pressed={active}
              className={cn(
                "overflow-hidden rounded-lg border-2 bg-[var(--bg-surface)] text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent-tan)] motion-reduce:transition-none",
                active ? "border-[var(--accent-tan)]" : "border-transparent hover:border-[var(--border-input)]",
              )}
              onClick={() => onChange(image.id)}
            >
              <img
                src={image.public_url}
                alt={image.alt_text ?? `Product image ${index + 1}`}
                className="photo-ratio w-full object-cover"
              />
              <span className="flex items-center justify-between gap-2 px-2 py-1 text-[11.5px] text-[var(--ink-secondary)]">
                Image {index + 1}
                {active ? <Check className="size-3.5 text-[var(--accent-tan)]" aria-hidden="true" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[11.5px] text-[var(--ink-muted)]">
        {selectedIndex >= 0
          ? `Linked to image ${selectedIndex + 1}.`
          : "Optional. Leave empty when the main product image is enough."}
      </p>
    </div>
  );
}