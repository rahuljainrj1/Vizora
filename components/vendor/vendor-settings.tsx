"use client";

/* eslint-disable @next/next/no-img-element */

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Check,
  ContactRound,
  ImagePlus,
  Palette,
  Save,
  Upload,
} from "lucide-react";
import { cloneElement, isValidElement, useId, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useToast } from "@/components/app/toast";
import {
  ErrorState,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { vendorSchema, type VendorInput } from "@/lib/schemas/vendor";
import { cn } from "@/lib/utils";
import type { Vendor } from "@/lib/types";

const sections = [
  {
    id: "business",
    title: "Business",
    description: "Business identity and public website",
    icon: Building2,
  },
  {
    id: "contact",
    title: "Contact",
    description: "Customer-facing contact details",
    icon: ContactRound,
  },
  {
    id: "brand",
    title: "Brand",
    description: "Logo and catalog accent color",
    icon: Palette,
  },
] as const;

type SettingsSection = (typeof sections)[number]["id"];

export function VendorSettings() {
  const {
    data,
    error: loadError,
    isLoading,
    refetch,
  } = useBootstrapQuery();

  if (isLoading) return <WorkspaceLoading />;

  if (loadError && !data?.vendor) {
    return (
      <ErrorState
        title="Couldn’t load settings"
        description={
          loadError instanceof Error ? loadError.message : "Please try again."
        }
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data?.vendor) {
    return (
      <ErrorState
        title="Settings unavailable"
        description="Vendor profile data is unavailable. Please try again."
        onRetry={() => void refetch()}
      />
    );
  }

  return <VendorSettingsForm initialVendor={data.vendor} />;
}

function VendorSettingsForm({ initialVendor }: { initialVendor: Vendor }) {
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const [vendor, setVendor] = useState<Vendor>(initialVendor);
  const [activeSection, setActiveSection] = useState<SettingsSection>("business");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoFileName, setLogoFileName] = useState<string | null>(null);
  const uploadId = useId();
  const form = useForm<VendorInput>({
    resolver: zodResolver(vendorSchema),
    defaultValues: {
      businessName: initialVendor.business_name,
      contactName: initialVendor.contact_name ?? "",
      phone: initialVendor.phone ?? "",
      email: initialVendor.email ?? "",
      website: initialVendor.website ?? "",
      address: initialVendor.address ?? "",
      city: initialVendor.city ?? "",
      state: initialVendor.state ?? "",
      country: initialVendor.country ?? "",
      businessCategory: initialVendor.business_category ?? "",
      brandColor: initialVendor.brand_color,
    },
  });
  const brandColor = useWatch({ control: form.control, name: "brandColor" });

  function selectSection(section: SettingsSection) {
    setActiveSection(section);
  }

  async function save(values: VendorInput) {
    setBusy(true);
    setActionError(null);
    try {
      const updated = await apiFetch<Vendor>("/api/vendor", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      setVendor(updated);
      form.reset(values);
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: "Settings saved",
        description: "Your workspace details have been updated.",
      });
    } catch (saveError) {
      const message =
        saveError instanceof Error ? saveError.message : "Please try again.";
      setActionError(message);
      pushToast({
        tone: "error",
        title: "Couldn’t save settings",
        description: message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(file: File) {
    setUploading(true);
    setActionError(null);
    try {
      const compressed = await compressImage(file, 900, 0.88);
      const formData = new FormData();
      formData.append("kind", "logo");
      formData.append("file", compressed);
      const upload = await apiFetch<{ publicUrl: string }>(
        "/api/uploads/catalog-asset",
        {
          method: "POST",
          body: formData,
        },
      );
      setVendor((current) => ({ ...current, logo_url: upload.publicUrl }));
      setLogoFileName(file.name);
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: "Logo updated",
        description: "The new logo is ready for your catalogs.",
      });
    } catch (uploadError) {
      const message =
        uploadError instanceof Error ? uploadError.message : "Please try again.";
      setActionError(message);
      pushToast({
        tone: "error",
        title: "Couldn’t upload logo",
        description: message,
      });
    } finally {
      setUploading(false);
    }
  }

  const selectedSection = sections.find((section) => section.id === activeSection)!;

  return (
    <div className="vizora-page grid gap-(--vizora-section-gap) py-5">
    <header className="grid gap-1">
      <p className="text-caption font-semibold uppercase tracking-[0.14em] text-accent">Administration</p>
      <h2 className="text-h1 font-semibold tracking-tight">Showroom settings</h2>
      <p className="text-detail text-muted">Manage the business details your customers see.</p>
    </header>
    <WorkspaceSplitView
      listLabel="Settings sections"
      detailLabel={selectedSection.title}
      list={
        <div className="divide-y divide-hairline">
          {sections.map((section, index) => {
            const Icon = section.icon;
            const selected = section.id === activeSection;
            return (
              <button
                key={section.id}
                type="button"
                aria-current={selected ? "true" : undefined}
                onClick={() => selectSection(section.id)}
                className={cn(
                  "grid w-full grid-cols-[40px_minmax(0,1fr)] gap-3 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
                  selected ? "bg-accent-soft/60" : "hover:bg-surface-card",
                )}
              >
                <span
                  className={cn(
                    "grid size-10 place-items-center rounded-control border",
                    selected
                      ? "border-accent/20 bg-surface-soft text-accent"
                      : "border-hairline bg-surface-card text-muted",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="text-detail font-semibold text-ink">
                      {section.title}
                    </span>
                    {index === 0 ? <Badge variant="outline">Required</Badge> : null}
                  </span>
                  <span className="mt-1 block text-caption leading-5 text-muted">
                    {section.description}
                  </span>
                </span>
              </button>
            );
          })}
          <div className="p-4">
            <div className="rounded-control border border-hairline bg-surface-card p-4 text-caption leading-5 text-muted">
              Changes apply to future catalogs and customer-facing session details.
            </div>
          </div>
        </div>
      }
      detail={
        <form onSubmit={form.handleSubmit(save)} noValidate className="grid min-h-full gap-6">
          <header className="grid gap-2">
            <p className="text-caption font-semibold uppercase tracking-[0.12em] text-muted">
              Workspace settings
            </p>
            <h2 className="text-h2 font-semibold tracking-[-0.02em] text-ink">
              {selectedSection.title}
            </h2>
            <p className="text-detail leading-6 text-body">
              {selectedSection.description}. Review the fields below, then save your
              changes.
            </p>
          </header>

          {actionError ? (
            <div
              role="alert"
              className="rounded-control border border-danger/25 bg-danger-soft px-4 py-3 text-detail text-danger"
            >
              {actionError}
            </div>
          ) : null}

          {activeSection === "business" ? (
            <SettingsGroup
              icon={<Building2 />}
              title="Business identity"
              description="The name shown across your workspace and generated catalogs."
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Business name"
                  required
                  error={form.formState.errors.businessName?.message}
                >
                  <Input
                    {...form.register("businessName")}
                    autoComplete="organization"
                    placeholder="Your showroom name"
                  />
                </Field>
                <Field label="Website" error={form.formState.errors.website?.message}>
                  <Input
                    {...form.register("website")}
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://yourshowroom.com"
                  />
                </Field>
              </div>
              <div className="rounded-control border border-hairline bg-surface-card p-4">
                <p className="text-detail font-medium text-ink">Catalog identity</p>
                <p className="mt-1 text-detail leading-6 text-muted">
                  Your business name is used on catalog covers, PDF exports, and shared
                  customer sessions.
                </p>
              </div>
            </SettingsGroup>
          ) : null}

          {activeSection === "contact" ? (
            <SettingsGroup
              icon={<ContactRound />}
              title="Contact information"
              description="Give customers a clear way to reach your showroom team."
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Contact name">
                  <Input
                    {...form.register("contactName")}
                    autoComplete="name"
                    placeholder="Primary contact"
                  />
                </Field>
                <Field label="Phone">
                  <Input
                    {...form.register("phone")}
                    type="tel"
                    autoComplete="tel"
                    placeholder="Phone number"
                  />
                </Field>
              </div>
              <Field label="Email" error={form.formState.errors.email?.message}>
                <Input
                  {...form.register("email")}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="hello@yourshowroom.com"
                />
              </Field>
              <Field label="Address">
                <Textarea
                  {...form.register("address")}
                  autoComplete="street-address"
                  placeholder="Showroom address"
                  rows={4}
                />
              </Field>
              <div className="vizora-form-grid">
                <Field label="City"><Input autoComplete="address-level2" {...form.register("city")} /></Field>
                <Field label="State"><Input autoComplete="address-level1" {...form.register("state")} /></Field>
                <Field label="Country"><Input autoComplete="country-name" {...form.register("country")} /></Field>
                <Field label="Business category"><Input {...form.register("businessCategory")} /></Field>
              </div>
            </SettingsGroup>
          ) : null}

          {activeSection === "brand" ? (
            <SettingsGroup
              icon={<Palette />}
              title="Brand assets"
              description="Keep generated catalogs recognizable with your logo and accent color."
            >
              <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-panel border border-hairline bg-surface-card p-6">
                  {vendor.logo_url ? (
                    <img
                      src={vendor.logo_url}
                      alt={`${vendor.business_name} logo`}
                      className="max-h-32 max-w-32 object-contain"
                    />
                  ) : (
                    <span className="text-display font-bold text-muted">V</span>
                  )}
                </div>
                <div className="grid content-start gap-3">
                  <div>
                    <p className="text-detail font-semibold text-ink">Showroom logo</p>
                    <p className="mt-1 text-detail leading-6 text-muted">
                      Upload a square PNG, JPG, or WebP. Large images are compressed
                      automatically.
                    </p>
                  </div>
                  <label
                    htmlFor={uploadId}
                    className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-control border border-hairline bg-surface-soft px-4 text-label font-semibold text-ink shadow-xs transition-colors hover:bg-surface-card focus-within:ring-2 focus-within:ring-focus-ring"
                  >
                    {uploading ? (
                      <Upload className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="size-4" aria-hidden="true" />
                    )}
                    {uploading ? "Uploading…" : "Upload logo"}
                    <input
                      id={uploadId}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadLogo(file);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {logoFileName ? (
                    <p className="inline-flex items-center gap-1.5 text-caption text-success">
                      <Check className="size-3.5" aria-hidden="true" />
                      {logoFileName} uploaded
                    </p>
                  ) : null}
                </div>
              </div>

              <Field
                label="Brand color"
                error={form.formState.errors.brandColor?.message}
                description="Used as the accent in generated catalog presentations."
              >
                <Input
                  {...form.register("brandColor")}
                  type="color"
                  className="h-12 w-20 shrink-0 p-1"
                />
              </Field>
              <p className="-mt-2 font-mono text-caption uppercase text-body">
                Current accent: {brandColor || "#000000"}
              </p>
            </SettingsGroup>
          ) : null}

          <footer className="sticky bottom-0 z-10 flex flex-col-reverse gap-3 border-t border-hairline bg-surface-soft/95 px-1 py-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <p className="text-caption leading-5 text-muted">
              {form.formState.isDirty
                ? "You have unsaved changes."
                : "All changes are saved."}
            </p>
            <Button type="submit" loading={busy} disabled={uploading}>
              <Save className="size-4" aria-hidden="true" />
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </footer>
        </form>
      }
    />
    </div>
  );
}

function SettingsGroup({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-5 rounded-panel border border-hairline bg-surface-soft p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-control border border-hairline bg-surface-card text-muted [&>svg]:size-5">
          {icon}
        </span>
        <div>
          <h3 className="text-detail font-semibold text-ink">{title}</h3>
          <p className="mt-1 text-detail leading-6 text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  error,
  description,
  required,
  children,
}: {
  label: string;
  error?: string;
  description?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const descriptionId = `${fieldId}-description`;
  const childProps = isValidElement(children)
    ? (children.props as Record<string, unknown>)
    : {};
  const describedBy = [
    childProps["aria-describedby"],
    description ? descriptionId : null,
    error ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ");
  const control = isValidElement(children)
    ? cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        id: fieldId,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })
    : children;

  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>
        {label}
        {required ? <span className="ml-1 text-danger">*</span> : null}
      </Label>
      {control}
      {description ? (
        <p id={descriptionId} className="text-caption leading-5 text-muted">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-detail text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
