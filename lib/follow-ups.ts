export type Reminder = {
  id: string;
  session_id: string;
  estimate_id: string | null;
  version: number;
  due_at: string;
  note: string;
  sessions: { customer_phone?: string | null; customer_name: string | null; title: string; assigned_salesperson: string | null };
};

export function reminderGroup(dueAt: string, now: Date) {
  const due = new Date(dueAt);
  if (due.getTime() <= now.getTime()) return "Overdue";
  return due.toDateString() === now.toDateString() ? "Today" : "Upcoming";
}

export function localInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function reminderPreset(preset: "hour" | "tomorrow" | "week", now: Date) {
  if (preset === "hour") return localInput(new Date(now.getTime() + 3600000));
  const due = new Date(now);
  due.setDate(due.getDate() + (preset === "tomorrow" ? 1 : 7));
  due.setHours(10, 0, 0, 0);
  return localInput(due);
}

export function reminderHref(row: Reminder) {
  return row.estimate_id ? "/sessions/" + row.session_id + "/estimates/" + row.estimate_id
    : "/sessions?status=all&session=" + row.session_id;
}
