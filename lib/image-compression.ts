export async function compressImage(file: File, maxSize = 1800, quality = 0.82) {
  if (!file.type.startsWith("image/")) return file;

  const dataUrl = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn’t read ${file.name}. Remove it or choose another photo.`));
    img.src = dataUrl;
  }).finally(() => URL.revokeObjectURL(dataUrl));

  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return file;

  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );

  if (!blob) return file;

  return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}

// Share in-flight work with Save and retries. Removing a file lets its cache
// entry be garbage collected. Two lanes bound the number of decoded images.
const prepared = new WeakMap<File, Promise<File>>();
const lanes = [Promise.resolve(), Promise.resolve()];
let lane = 0;

export function prepareProductPhoto(file: File): Promise<File> {
  const cached = prepared.get(file);
  if (cached) return cached;
  const slot = lane++ % lanes.length;
  const task = lanes[slot].then(() => compressImage(file));
  prepared.set(file, task);
  lanes[slot] = task.then(() => undefined, () => { prepared.delete(file); });
  return task;
}
