import type { VendorContext } from "./auth";
import { insightStart, summarizeShowroom, type InsightDays, type InsightEvent, type InsightSession } from "@/lib/showroom-insights";

const pageSize = 500;

async function readPages<T extends { id: string }>(load: (cursor?: string) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const result: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const { data, error } = await load(cursor);
    if (error) throw new Error(error.message);
    if (!data?.length) return result;
    result.push(...data);
    if (data.length < pageSize) return result;
    cursor = data[data.length - 1].id;
  }
}

export async function getShowroomInsights({ client, vendor }: VendorContext, days: InsightDays, now: Date) {
  const [sessions, events] = await Promise.all([
    readPages<InsightSession>(cursor => {
      const query = client.from("sessions")
        .select("id,title,customer_name,status,created_at,last_opened_at")
        .eq("vendor_id", vendor.id).order("id").limit(pageSize);
      return cursor ? query.gt("id", cursor) : query;
    }),
    readPages<InsightEvent>(cursor => {
      const query = client.from("session_events")
        .select("id,session_id,event_type,product_id,selected:metadata->>selected,created_at")
        .eq("vendor_id", vendor.id).gte("created_at", insightStart(days, now).toISOString())
        .lte("created_at", now.toISOString())
        .in("event_type", ["session_opened", "revisit", "product_shortlisted", "discussed", "note_added"])
        .order("id").limit(pageSize);
      return (cursor ? query.gt("id", cursor) : query).overrideTypes<InsightEvent[], { merge: false }>();
    }),
  ]);
  const { popular, ...insights } = summarizeShowroom(sessions, events, days, now);
  if (!popular.length) return { ...insights, products: [] };
  const { data, error } = await client.from("products").select("id,name,sku")
    .eq("vendor_id", vendor.id).in("id", popular.map(([id]) => id));
  if (error) throw new Error(error.message);
  const byId = new Map(data.map(product => [product.id, product]));
  return {
    ...insights,
    products: popular.flatMap(([id, count]) => {
      const product = byId.get(id);
      return product ? [{ ...product, count }] : [];
    }),
  };
}
