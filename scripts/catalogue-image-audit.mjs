// Run after CATALOGUE_CAPTURE=1 npm run benchmark:client. Requires Poppler.
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { samples } from "../tests/fixtures/browser-truth.mjs";
const dir = "tmp/client-benchmark/";
const thumbnail = (image) =>
  image.resize(32, 32, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
const source = process.env.CATALOGUE_PDF_DIR ?? "samples";
const truth = process.env.CATALOGUE_TRUTH_JSON
  ? JSON.parse(await readFile(process.env.CATALOGUE_TRUTH_JSON, "utf8"))
  : samples;
const audit = [];
for (const file of Object.keys(truth)) {
  const pages = JSON.parse(await readFile(dir + file + ".json"));
  for (const { page, records } of pages) {
    if (!records.length) continue;
    const pdf = execFileSync(
      "pdftoppm",
      [
        "-f",
        String(page),
        "-l",
        String(page),
        "-singlefile",
        "-scale-to",
        "1500",
        "-png",
        source + "/" + file,
      ],
      { maxBuffer: 16000000 },
    );
    const { width, height } = await sharp(pdf).metadata();
    for (const [i, r] of records.entries()) {
      const item = { file, page, identity: r.fields.sku || r.fields.name, photo: r.photo, error: null };
      audit.push(item);
      if (!r.photo) continue;
      const [left, top, right, bottom] = r.photo.map((v, j) =>
        Math.round((v * (j % 2 ? height : width)) / 1000),
      );
      const a = await thumbnail(sharp(pdf).extract({ left, top, width: right - left, height: bottom - top }));
      const crop = sharp(dir + "crops/" + file + "-" + page + "-" + i + ".jpg");
      const metadata = await crop.metadata();
      item.pixels = [metadata.width, metadata.height];
      const b = await thumbnail(crop);
      const difference = (pixels) =>
        Number((pixels.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0) / pixels.length).toFixed(2));
      item.error = difference(a);
      const expected = truth[file]?.records?.find(
        (ref) => ref.page === page && (ref.sku || ref.name) === item.identity,
      );
      if (expected?.photo) {
        const [x, y, r, bottom] = expected.photo.map((v, j) =>
          Math.round((v * (j % 2 ? height : width)) / 1000),
        );
        item.referenceError = difference(
          await thumbnail(sharp(pdf).extract({ left: x, top: y, width: r - x, height: bottom - y })),
        );
      }
    }
  }
  const rows = audit.filter((r) => r.file === file);
  console.log(
    file,
    rows.length,
    rows
      .filter((r) => r.error === null || r.error > 15 || r.referenceError > 15)
      .map((r) => [r.page, r.identity, r.error]),
  );
}
await writeFile(dir + "pixel-audit.json", JSON.stringify(audit, null, 2));
