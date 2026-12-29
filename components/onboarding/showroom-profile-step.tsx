"use client";

import { showroomOptions, suggestedSpace } from "@/lib/showroom";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { spaces, type Space } from "@/lib/kitchen-rendering/space";
import { OptionSelect } from "@/components/ui/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { workspaceFetch } from "@/lib/client-api";
import type { Vendor } from "@/lib/types";

const fields = [
  { name: "businessName", label: "Showroom / business name", autoComplete: "organization", placeholder: "Oak & Stone Interiors", wide: true, required: true },
  { name: "email", label: "Business email", type: "email", autoComplete: "email", placeholder: "hello@showroom.com" },
  { name: "phone", label: "Contact number", type: "tel", autoComplete: "tel", placeholder: "+91 98765 43210" },
  { name: "website", label: "Website", type: "url", autoComplete: "url", placeholder: "https://yourshowroom.com" },
  { name: "address", label: "Business address", autoComplete: "street-address", placeholder: "Street address", wide: true },
  { name: "city", label: "City", autoComplete: "address-level2" },
  { name: "state", label: "State", autoComplete: "address-level1" },
  { name: "country", label: "Country", autoComplete: "country-name" },
] as const;

export function ShowroomProfileStep({ vendor, busy, onSave, startingSpace }: {
  startingSpace?: Space["type"];
  vendor: Vendor;
  busy: boolean;
  onSave: (profile: Record<string, FormDataEntryValue>, exit: boolean) => Promise<void>;
}) {
  const [industry, setIndustry] = useState(vendor.business_category ?? "");
  const [room, setRoom] = useState<string>(startingSpace ?? suggestedSpace(industry));
  const [pickedRoom, setPickedRoom] = useState(Boolean(startingSpace));
  const router = useRouter();
  const [logo, setLogo] = useState(vendor.logo_url);
  const [uploading, setUploading] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [logoMessage, setLogoMessage] = useState("");
  const values = {
    businessName: vendor.business_name,
    email: vendor.email,
    phone: vendor.phone,
    website: vendor.website,
    address: vendor.address,
    city: vendor.city,
    state: vendor.state,
    country: vendor.country,
  };

  async function upload(file: File) {
    setLogoError("");
    setLogoMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setLogoError("Choose a JPG, PNG or WebP image under 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("kind", "logo");
      data.append("file", file);
      const result = await workspaceFetch<{ publicUrl: string }>(vendor.id, "/api/uploads/catalog-asset", {
        method: "POST", body: data,
      });
      setLogo(result.publicUrl);
      setLogoMessage("Logo saved.");
      router.refresh();
    } catch (problem) {
      setLogoError(problem instanceof Error ? problem.message : "Couldn’t upload the logo.");
    } finally {
      setUploading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    void onSave(Object.fromEntries(new FormData(event.currentTarget)), submitter?.value === "exit");
  }

  function renderFields(items: readonly (typeof fields)[number][]) {
    return (<div className="vizora-form-grid">
      {items.map(field => <FormField
        key={field.name}
        id={`setup-${field.name}`}
        className={"wide" in field ? "vizora-form-wide" : undefined}
        label={<>{field.label}
          {field.name === "businessName" && <span className="text-accent"> *</span>}
          {field.name === "website" && <span className="font-normal text-muted"> · Optional</span>}
        </>}
      >
        <Input id={`setup-${field.name}`} name={field.name} defaultValue={values[field.name] ?? ""}
          type={"type" in field ? field.type : "text"} autoComplete={"autoComplete" in field ? field.autoComplete : undefined}
          placeholder={"placeholder" in field ? field.placeholder : undefined} required={"required" in field}
          maxLength={field.name === "address" || field.name === "website" ? 300 : field.name === "email" ? 254 : 120} />
      </FormField>)}
    </div>);
  }

  return <form onSubmit={submit} className="grid gap-(--vizora-section-gap)" aria-busy={busy || uploading}>
    {renderFields(fields.slice(0, 1))}
    <div className="grid min-w-0 gap-2">
      <p className="text-detail font-semibold">Showroom type</p>
      <OptionSelect label="Showroom type" placeholder="Choose your showroom type" value={industry}
        options={showroomOptions(vendor.business_category)} disabled={busy || uploading}
        onValueChange={value => {
          setIndustry(value);
          if (!pickedRoom) setRoom(suggestedSpace(value));
        }} />
      <input type="hidden" name="businessCategory" value={industry} />
    </div>
    <div className="grid min-w-0 gap-2">
      <p className="text-detail font-semibold">Which space should Design Studio open first?</p>
      <OptionSelect label="Starting space" value={room} onValueChange={value => { setPickedRoom(true); setRoom(value); }}
        options={spaces.map(value => ({ value, label: value }))} disabled={busy || uploading} className="w-full" />
      <input type="hidden" name="startingSpace" value={room} />
      <p className="text-caption text-muted">This sets the default for Design Studio 2.0. Switch rooms anytime in My space. Saved designs open as usual.</p>
    </div>
    <details className="min-w-0" onInvalidCapture={event => { event.currentTarget.open = true; }}>
      <summary className="min-h-11 cursor-pointer py-2 text-detail font-semibold">Logo and business details (optional)</summary>
      <div className="grid gap-4">
    <div className="flex flex-wrap items-center gap-4 rounded-control border border-hairline bg-surface-card px-4 py-3">
      <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-control border border-hairline bg-surface-soft text-h4 font-semibold text-[var(--brand-wordmark)]">
        {logo ? <Image unoptimized src={logo} alt="Showroom logo" width={56} height={56} className="size-full object-contain" /> : vendor.business_name.trim().slice(0, 1).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <Label htmlFor="setup-logo" className="mb-1.5 block">Business logo <span className="font-normal text-muted">· Optional</span></Label>
        <Input id="setup-logo" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy}
          onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.currentTarget.value = ""; }}
          className="max-w-xs border-0 bg-transparent px-0 file:me-2 file:text-accent" />
        <p className="text-caption text-muted">JPG, PNG or WebP, up to 5 MB</p>
        {logoError && <p role="alert" className="mt-1 text-detail text-danger">{logoError}</p>}
        {(uploading || logoMessage) && <p role="status" className="mt-1 text-detail text-muted">{uploading ? "Uploading logo…" : logoMessage}</p>}
      </div>
    </div>

        {renderFields(fields.slice(1))}
      </div>
    </details>
    <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-5">
      <Button variant="ink" type="submit" value="continue" loading={busy} disabled={uploading}>Save and continue</Button>
      <Button type="submit" value="exit" variant="outline" disabled={busy || uploading}>Save and exit</Button>
    </div>
  </form>;
}
