import type { VendorContext } from "@/lib/supabase/auth";
import { checked } from "./service";
import type { ProductOverviewStats } from "./types";

const pageSize = 500;
const days = 30;

export async function productOverview({ client, vendor }: VendorContext, timeZone: string): Promise<ProductOverviewStats> {
  const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" });
  const today = new Date(dateFormat.format(new Date()) + "T00:00:00Z");
  const dates = new Map<string, number>();
  for (let ago = days - 1; ago >= 0; ago--) {
    const day = new Date(today);
    day.setUTCDate(day.getUTCDate() - ago);
    dates.set(day.toISOString().slice(0, 10), 0);
  }

  const categories = new Map<string, { label: string; count: number }>();
  const finishes = new Map<string, { label: string; count: number }>();
  const materials = new Map<string, { label: string; count: number }>();
  function tally(counts: typeof categories, value: string | null | undefined, fallback: string) {
    const label = value?.trim() || fallback;
    const key = label.toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count++;
    else counts.set(key, { label, count: 1 });
  }

  const productIds = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const query = client.from("products")
      .select("id,sku,created_at,status,material_type,finish_color,colour:catalogue_attributes->>colour,categories!products_category_vendor_fk(name)")
      .eq("vendor_id", vendor.id).order("id").limit(pageSize);
    if (cursor) query.gt("id", cursor);
    const rows = checked(await query) ?? [];
    for (const row of rows) {
      productIds.add(row.id);
      if (typeof row.sku !== "string" || !row.sku.trim()) continue;
      const day = dateFormat.format(new Date(row.created_at));
      const count = dates.get(day);
      if (count !== undefined) dates.set(day, count + 1);
      if (row.status !== "active") continue;
      // PostgREST returns a single related category for this foreign key.
      const category = row.categories as unknown as { name: string } | null;
      tally(categories, category?.name, "Uncategorised");
      tally(finishes, row.colour?.trim() || row.finish_color, "Unspecified");
      tally(materials, row.material_type, "Unspecified");
    }
    if (rows.length < pageSize) break;
    cursor = rows[rows.length - 1].id;
  }

  let catalogueCount = 0;
  let catalogueProductCount = 0;
  cursor = undefined;
  for (;;) {
    const query = client.from("catalogs").select("id,product_order")
      .eq("vendor_id", vendor.id).order("id").limit(pageSize);
    if (cursor) query.gt("id", cursor);
    const rows = checked(await query) ?? [];
    for (const row of rows) {
      catalogueCount++;
      if (Array.isArray(row.product_order)) {
        const members = new Set(row.product_order.filter(id => typeof id === "string" && productIds.has(id)));
        catalogueProductCount += members.size;
      }
    }
    if (rows.length < pageSize) break;
    cursor = rows[rows.length - 1].id;
  }

  const sorted = (counts: typeof categories) =>
    [...counts.values()].sort((first, second) => second.count - first.count || first.label.localeCompare(second.label));

  return {
    daily: [...dates].map(([date, count]) => ({ date, count })),
    categories: sorted(categories),
    finishes: sorted(finishes),
    materials: sorted(materials),
    catalogueCount,
    averageProductsPerCatalogue: catalogueCount ? catalogueProductCount / catalogueCount : null,
  };
}
