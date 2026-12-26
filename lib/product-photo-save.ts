// Storage can start before the product exists. Attach rows only after both
// operations succeed, and never retry a committed product as a new insert.
export async function saveWithPhotos<T>(
  create: () => Promise<T>,
  upload: () => Promise<{ attach: () => Promise<unknown>; discard: () => Promise<void> }>,
) {
  const [details, photos] = await Promise.allSettled([create(), upload()]);
  if (details.status === "rejected") {
    if (photos.status === "fulfilled") await photos.value.discard();
    throw details.reason;
  }
  const product = details.value;
  if (photos.status === "rejected") return { product, photosSaved: false };
  try {
    await photos.value.attach();
    return { product, photosSaved: true };
  } catch {
    // The storage layer handles cleanup when rollback is certain.
    return { product, photosSaved: false };
  }
}
