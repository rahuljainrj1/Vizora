"use client";

import { useRef, useState } from "react";
import { ProductDetails } from "@/components/catalogue/catalogue-workspace";
import { UploadDialog } from "@/components/catalogue/upload-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { Pagination } from "@/components/ui/pagination";
import { Radio } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ComponentFixture() {
  const [preview, setPreview] = useState("");
  const main = { id: "main", name: "Continuous profile", sku: "CBP-01" };
  const spare = { id: "spare", name: "End cap", sku: "CBP 01 EC Slotted" };
  const [catalogue, setCatalogue] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState("stock");

  return (
    <main className="vizora-page grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap gap-2">
        <Button ref={trigger} type="button" onClick={() => setOpen(true)}>Remove item</Button>
        <Button type="button" loading={busy} onClick={() => setBusy(true)}>Save draft</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline">More actions</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>Duplicate item</DropdownMenuItem>
            <DropdownMenuItem>Download this item for the customer’s product selection</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ConfirmDialog open={open} title="Remove item?" description="The item will be removed from this selection."
        confirmLabel="Remove" onCancel={() => setOpen(false)} onConfirm={() => setAttempted(true)}
        error={attempted ? "The item could not be removed." : undefined} restoreFocus={() => trigger.current?.focus()} />
      <FormField id="project" label="Project name" hint="Use the customer’s project name." error="Enter a project name.">
        <Input id="project" aria-invalid="true" aria-describedby="project-hint project-error" />
      </FormField>
      <FormField id="delivery" label="Delivery date"><Input id="delivery" type="date" /></FormField>
      <div className="flex flex-wrap items-center gap-2">
        <Checkbox aria-label="Include notes" />
        <Switch aria-label="Featured product" />
        <fieldset className="flex gap-2">
          <legend>Finish</legend>
          <label className="vizora-touch inline-flex items-center gap-2"><Radio name="finish" defaultChecked /> Matte</label>
          <label className="vizora-touch inline-flex items-center gap-2"><Radio name="finish" /> Satin</label>
        </fieldset>
      </div>
      <OptionSelect label="Availability" value={selection} onValueChange={setSelection} options={[
        { value: "stock", label: "In stock" }, { value: "order", label: "On order" },
      ]} />
      <Tabs defaultValue="details">
        <TabsList aria-label="Product information">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>
        <TabsContent value="details">Product details</TabsContent>
        <TabsContent value="notes">Product notes</TabsContent>
      </Tabs>
      {process.env.NEXT_PUBLIC_CATALOGUE_BROWSER === "1" && <Button onClick={() => setCatalogue(true)}>Test catalogue upload</Button>}
      {process.env.NEXT_PUBLIC_CATALOGUE_BROWSER === "1" &&
        <Button onClick={() => setPreview(main.id)}>Test product preview</Button>}
      {preview && <div data-testid="product-preview" className="min-w-0">
        <ProductDetails key={preview} product={{
          ...(preview === main.id ? main : spare),
          ...(preview === main.id ? {spareParts: [spare]} : {parentProduct: main}),
          brand: null, manufacturer: null, collection: null, description: null, material_type: null,
          finish_color: null, status: "active", updated_at: "2026-01-01", category_id: null, category: "Hardware",
          compatibleSurfaces: [], catalogue_attributes: {}, variants: [],
          assets: [{id: "photo", asset_type: "photograph", asset_metadata: {}, is_primary: true, url: "/file.svg"}],
        }} busy={false} openingEditor={false} editUnavailable={false} selectRelated={setPreview} />
      </div>}
      {catalogue && <UploadDialog onClose={() => setCatalogue(false)} onQueued={() => setBusy(false)} />}
      <Pagination label="Result pages" offset={offset} pageSize={10} total={20} onPageChange={setOffset} />
    </main>
  );
}
