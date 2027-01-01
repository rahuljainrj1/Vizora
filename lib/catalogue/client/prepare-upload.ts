// Leave room for multipart headers below the hosting request limit.
export async function prepareUpload(form: FormData, signal: AbortSignal) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 4 * 1024 * 1024) return form;
  const ticket = await fetch("/api/catalogue?upload=source", { method: "POST", signal });
  const result = await ticket.json().catch(() => null);
  if (!ticket.ok || !result?.data?.signedUrl || !result.data.id) {
    throw Error(result?.error || "Could not start PDF upload (HTTP " + ticket.status + ").");
  }
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", file.slice(0, file.size, "application/pdf"), "source.pdf");
  const response = await fetch(result.data.signedUrl, { method: "PUT", body, signal });
  if (!response.ok) throw Error("Private PDF storage rejected the upload (HTTP " + response.status + ").");
  const metadata = new FormData();
  form.forEach((value, key) => { if (key !== "file") metadata.set(key, value); });
  metadata.set("sourceId", result.data.id);
  metadata.set("sourceName", file.name);
  return metadata;
}
