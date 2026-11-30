"use client";

/* eslint-disable @next/next/no-img-element */

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ChevronDown, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { cloneElement, isValidElement, useEffect, useId, useMemo, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { cn } from "@/lib/utils";
import type { Category, ProductImage, ProductWithImages } from "@/lib/types";
import { Button } from "@/components/ui/button";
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

const formSchema = z.object({
  sku: z.string().trim().min(1, "SKU is required"),
  name: z.string().trim().min(1, "Product name is required"),
  categoryId: z.string().optional(),
  newCategoryName: z.string().trim().optional(),
  materialType: z.string().trim().optional(),
  finishColor: z.string().trim().optional(),
  description: z.string().trim().optional(),
  tagsText: z.string().trim().optional(),
  featured: z.boolean(),
  options: z.array(
    z.object({
      label: z.string().trim().optional(),
      finishColor: z.string().trim().optional(),
      imageId: z.string().optional(),
      linkedProductId: z.string().optional(),
    }),
  ),
});

export type ProductOptionPayload = {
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
}: {
  open: boolean;
  product: ProductWithImages | null;
  categories: Category[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: ProductFormPayload, files: File[]) => Promise<void>;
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
    resolver: zodResolver(formSchema),
    defaultValues: {
      sku: "",
      name: "",
      categoryId: "",
      newCategoryName: "",
      materialType: "",
      finishColor: "",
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
  const watchedOptions = useWatch({
    control: form.control,
    name: "options",
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      sku: product?.sku ?? "",
      name: product?.name ?? "",
      categoryId: product?.category_id ?? "",
      newCategoryName: "",
      materialType: product?.material_type ?? "",
      finishColor: product?.finish_color ?? "",
      description: product?.description ?? "",
      tagsText: product?.tags.join(", ") ?? "",
      featured: product?.featured ?? false,
      options:
        product?.options.map((option) => ({
          label: option.label,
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
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{product ? "Edit product" : "Add product"}</DialogTitle>
          <DialogDescription>
            Keep the entry clear with consistent specifications, imagery, and finish options.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={form.handleSubmit(submit)}
          className="grid"
        >
          <div className="grid gap-7 p-5 sm:p-7">
            <FormSection
              number="01"
              title="Product details"
              description="The core information used in catalogs and customer sessions."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="SKU" error={form.formState.errors.sku?.message}>
                  <Input {...form.register("sku")} placeholder="STONE-042" autoComplete="off" />
                </Field>
                <Field label="Product name" error={form.formState.errors.name?.message}>
                  <Input {...form.register("name")} placeholder="Fluted stone panel" />
                </Field>
              </div>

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

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Material type">
                  <Input {...form.register("materialType")} placeholder="Veneer, stone, metal" />
                </Field>
                <Field label="Finish / color">
                  <Input {...form.register("finishColor")} placeholder="Matte walnut" />
                </Field>
              </div>
            </FormSection>

            <FormSection
              number="02"
              title="Description and discovery"
              description="Help customers understand the product and find it quickly."
            >
              <Field label="Description">
                <Textarea
                  {...form.register("description")}
                  placeholder="Short showroom-friendly description"
                  rows={4}
                />
              </Field>
              <div className="grid gap-2">
                <Field label="Tags">
                  <Input
                    {...form.register("tagsText")}
                    placeholder="premium, wall panel, living room"
                    aria-describedby="product-tags-help"
                  />
                </Field>
                <span id="product-tags-help" className="-mt-1 text-xs leading-5 text-muted">
                  Separate tags with commas.
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-control border border-hairline bg-surface-card p-4">
                <div>
                  <p className="text-sm font-medium text-ink">Featured product</p>
                  <p className="mt-1 text-sm leading-5 text-muted">
                    Highlight this SKU in selection and catalog workflows.
                  </p>
                </div>
                <Switch
                  aria-label="Featured product"
                  checked={featured}
                  onCheckedChange={(checked) =>
                    form.setValue("featured", checked, { shouldDirty: true })
                  }
                />
              </div>
            </FormSection>

            <FormSection
              number="03"
              title="Product imagery"
              description="Use clear, well-lit images. Large files are compressed before upload."
            >
              <label
                htmlFor={uploadId}
                className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-control border border-dashed border-hairline-strong bg-surface-card px-6 py-6 text-center transition-colors hover:border-accent hover:bg-accent-soft/40 focus-within:ring-2 focus-within:ring-focus-ring"
              >
                <Upload className="mb-3 size-6 text-body" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">Upload product images</span>
                <span className="mt-2 max-w-sm text-sm leading-6 text-muted">
                  Choose one or more images. You can review the previews before saving.
                </span>
                <input
                  id={uploadId}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(event) =>
                    setFiles(Array.from(event.target.files ?? []))
                  }
                />
              </label>

              {previews.length ? (
                <div className="grid gap-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-ink">
                      {previews.length} new {previews.length === 1 ? "image" : "images"}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFiles([])}
                      className="min-h-11 text-xs font-semibold text-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      Clear selection
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {previews.map((preview, index) => (
                      <div
                        key={preview.url}
                        className="relative overflow-hidden rounded-control border border-hairline bg-canvas"
                      >
                        <img
                          src={preview.url}
                          alt={preview.name}
                          className="photo-ratio w-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`Remove ${preview.name}`}
                          onClick={() =>
                            setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))
                          }
                          className="absolute right-1 top-1 grid size-11 place-items-center rounded-control bg-surface-soft/95 text-body shadow-sm hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        >
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {product?.images.length ? (
                <div className="grid gap-3">
                  <p className="text-sm font-medium text-ink">Existing images</p>
                  <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {product.images.map((image, index) => (
                      <figure
                        key={image.id}
                        className="overflow-hidden rounded-control border border-hairline bg-canvas"
                      >
                        <img
                          src={image.public_url}
                          alt={image.alt_text ?? `Product image ${index + 1}`}
                          className="photo-ratio w-full object-cover"
                        />
                        <figcaption className="px-2.5 py-2 text-xs text-muted">
                          Image {index + 1}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              ) : null}
            </FormSection>

            <FormSection
              number="04"
              title="Finish options"
              description="Add color or surface variants of the same SKU. Shared details stay unchanged."
            >
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    optionFields.append({
                      label: "",
                      finishColor: "",
                      imageId: "",
                      linkedProductId: "",
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Add finish
                </Button>
              </div>

              {optionFields.fields.length ? (
                <div className="grid gap-3">
                  {optionFields.fields.map((field, index) => (
                    <div
                      key={field.id}
                      className="grid gap-4 rounded-panel border border-hairline bg-surface-card p-4 sm:p-5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-ink">Finish {index + 1}</p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove finish ${index + 1}`}
                          onClick={() => optionFields.remove(index)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Display name">
                          <Input
                            {...form.register(`options.${index}.label`)}
                            placeholder="Champagne gold"
                          />
                        </Field>
                        <Field label="Finish / color">
                          <Input
                            {...form.register(`options.${index}.finishColor`)}
                            placeholder="Brushed warm gold"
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
              ) : (
                <div className="rounded-control border border-dashed border-hairline bg-surface-card px-4 py-5 text-sm leading-6 text-muted">
                  No finish options yet. Add one only when this SKU is sold in multiple colors or surface treatments.
                </div>
              )}
            </FormSection>
          </div>

          <footer className="sticky bottom-0 z-10 flex flex-col-reverse gap-3 border-t border-hairline bg-surface-soft/95 px-5 py-4 backdrop-blur-md sm:flex-row sm:justify-end sm:px-7">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {busy ? "Saving…" : product ? "Save product" : "Create product"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FormSection({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 border-b border-hairline pb-7 last:border-b-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-badge border border-hairline bg-surface-card text-[11px] font-semibold text-muted">
          {number}
        </span>
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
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
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>{label}</Label>
      {control}
      {error ? (
        <span id={errorId} role="alert" className="text-sm text-danger">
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
  categories: Category[];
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
    <div className="grid gap-2">
      <Label htmlFor={triggerId}>Category</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={triggerId}
            type="button"
            aria-expanded={open}
            className="flex min-h-11 w-full items-center justify-between rounded-control border border-hairline bg-surface-soft px-3.5 py-2.5 text-left text-sm text-ink shadow-xs outline-none transition-colors hover:border-hairline-strong focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <span className="truncate">{selectedLabel}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "h-4 w-4 shrink-0 text-body transition-transform duration-150",
                open ? "rotate-180" : "",
              )}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] p-2"
        >
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              aria-label="Search or add category"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search or add category"
              className="bg-surface-soft pl-9"
            />
          </label>

          <div className="mt-2 grid max-h-64 gap-1 overflow-y-auto">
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
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent"
                onClick={() => {
                  onNewCategory(query.trim());
                  setQuery("");
                  setOpen(false);
                }}
              >
                <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
                Add “{query.trim()}”
              </button>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {newCategoryName ? (
        <p className="text-sm text-muted">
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
        "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent",
        active ? "bg-accent-soft text-ink" : "text-body",
      )}
      onClick={onClick}
    >
      <span className="truncate font-medium">{label}</span>
      {active ? <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" /> : null}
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
      <div className="rounded-control border border-dashed border-hairline bg-surface-soft px-4 py-4 text-sm leading-6 text-muted">
        Upload and save product images first, then reopen this SKU to attach a
        finish option to a specific image.
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <Label>Linked image</Label>
        {value ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-control px-2 text-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            onClick={() => onChange("")}
          >
            Clear image
          </button>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {images.map((image, index) => {
          const active = image.id === value;
          return (
            <button
              key={image.id}
              type="button"
              className={cn(
                "overflow-hidden rounded-control border-2 bg-surface-soft text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                active ? "border-accent" : "border-hairline hover:border-hairline-strong",
              )}
              onClick={() => onChange(image.id)}
            >
              <img
                src={image.public_url}
                alt={image.alt_text ?? `Product image ${index + 1}`}
                className="photo-ratio w-full object-cover"
              />
              <span className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-body">
                Image {index + 1}
                {active ? <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        {selectedIndex >= 0
          ? `Linked to image ${selectedIndex + 1}.`
          : "Optional. Leave empty when the main product image is enough."}
      </p>
    </div>
  );
}
