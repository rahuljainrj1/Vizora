import { windowFor } from "./metrics.mjs";

async function pages(build) {
  const rows = [];
  let cursor;
  do {
    let query = build().order("id").limit(250);
    if (cursor) query = query.gt("id", cursor);
    const {data,error} = await query;
    if (error || !data) throw new Error("Pilot query failed. Check server credentials and database migrations.");
    if (!data.length) return rows;
    rows.push(...data);
    cursor = data.at(-1).id;
  } while (cursor);
  return rows;
}

export async function readPilot(client, row, now) {
  const {start,end} = windowFor(row, now);
  if (!row.consent || !row.vendorId || !(start < end)) throw new Error("No active enrollment");
  const {data,error} = await client.from("vendors").select("id").eq("id",row.vendorId).maybeSingle();
  if (error || !data) throw new Error("Cannot verify the enrolled workspace.");
  const range = (table, columns, timestamp) => client.from(table).select(columns)
    .eq("vendor_id",row.vendorId).gte(timestamp,new Date(start).toISOString()).lt(timestamp,new Date(end).toISOString());
  const [sessions,events,estimates,reminders] = await Promise.all([
    pages(() => range("sessions","id,created_at","created_at")),
    pages(() => range("session_events","id,session_id,created_at,event_type,selected:metadata->>selected","created_at")
      .in("event_type",["session_opened","product_shortlisted","product_decision"])),
    pages(() => range("estimates","id,session_id,shared_at","shared_at")),
    pages(() => range("session_follow_ups","id,session_id,due_at,closed_at,outcome","due_at")),
  ]);
  return {sessions,events,estimates,reminders};
}
