import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { extractPage, fieldsSchema } from "../lib/catalogue/model.mjs";

const execute = promisify(execFile);
async function poppler(binary, args) {
  const { stdout } = await execute(binary, args, { maxBuffer: 12 * 1024 * 1024, timeout: 60_000 });
  return stdout;
}

async function readScannedPage(input, work, page, crop = []) {
  const prefix = join(work, "ocr-" + page);
  const image = prefix + ".png";
  try {
    await poppler("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to", "2800",
      ...crop, "-gray", "-png", "-singlefile", input, prefix]);
    try {
      const { stdout } = await execute("tesseract", [image, "stdout", "-l", "eng", "--psm", "11"], {
        timeout: 45_000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, OMP_THREAD_LIMIT: "1" },
      });
      return stdout;
    } catch (error) {
      if (error.code === "ENOENT" || /Error opening data file|Failed loading language/.test(error.stderr ?? "")) {
        throw new Error("Local OCR requires Tesseract and its English language data on the catalogue worker.");
      }
      throw new Error("Local OCR could not read page " + page + ".", { cause: error });
    }
  } finally {
    await rm(image, { force: true });
  }
}

async function pageImage(input, work, page) {
  const listed = await poppler("pdfimages", ["-f", String(page), "-l", String(page), "-list", input]);
  const displayArea = row => (+row[3] / Math.max(1, +row[12])) * (+row[4] / Math.max(1, +row[13]));
  const images = listed.split("\n").slice(2).map(line => line.trim().split(/\s+/))
    .filter(parts => parts[2] === "image" && +parts[3] >= 200 && +parts[4] >= 160)
    .sort((a, b) => displayArea(b) - displayArea(a));
  const [first, second] = images;
  if (!first || (+first[3] * +first[4]) > 12_000_000 ||
      (second && displayArea(second) * 1.5 > displayArea(first))) return null;
  const all = listed.trim().split("\n").slice(2);
  if (all.length > 25 || all.some(line => {
    const parts = line.trim().split(/\s+/);
    return (+parts[3] * +parts[4]) > 12_000_000;
  })) return null;
  const prefix = "image-" + page;
  await poppler("pdfimages", ["-f", String(page), "-l", String(page), "-png", input, join(work, prefix)]);
  const target = (await readdir(work)).find(name => name === prefix + "-" + first[1].padStart(3, "0") + ".png");
  if (!target) return null;
  return { file: join(work, target), metadata: { width: +first[3], height: +first[4], format: "png", textureStatus: "unprepared" } };
}

export async function extractPdf(input, work, hints, persist, progress) {
  const info = await poppler("pdfinfo", [input]);
  const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
  if (!pages || pages > 300) throw new Error("Use an unlocked PDF with 1–300 pages.");
  const text = await poppler("pdftotext", ["-layout", input, "-"]);
  const pageTexts = text.split("\f");
  const candidates = [];
  for (let index = 0; index < pages; index++) {
    const page = index + 1;
    const pageText = pageTexts[index] ?? "";
    let method = "pdf-text";
    let matches = extractPage(pageText);
    if (!matches.length && pageText.trim().length < 200) {
      method = "local-ocr";
      matches = extractPage(await readScannedPage(input, work, page));
      // Isolate the spec column when nearby illustrations interfere with OCR.
      if (!matches.length) {
        matches = extractPage(await readScannedPage(input, work, page, ["-W", "1150"]));
      }
    }
    if (matches.length) {
      const prefix = join(work, "preview-" + page);
      await poppler("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to", "1100", "-jpeg", "-singlefile", input, prefix]);
      const preview = await persist("source", "page-" + page + ".jpg", await readFile(prefix + ".jpg"), "image/jpeg");
      let image = null;
      let asset = {};
      const embedded = matches.length === 1 ? await pageImage(input, work, page).catch(() => null) : null;
      if (embedded) {
        image = await persist("image", "page-" + page + ".png", await readFile(embedded.file), "image/png");
        asset = { ...embedded.metadata, associationConfidence: "low" };
      }
      for (const [ordinal, match] of matches.entries()) {
        const original = fieldsSchema.parse(match.fields);
        const fields = { ...original };
        for (const key of ["brand", "category", "collection"]) fields[key] ??= hints[key] ?? null;
        candidates.push({ page, ordinal, preview, image, asset, fields,
          original: { fields: original, evidence: match.evidence, confidence: "low", method } });
      }
    }
    if (candidates.length > 2000) throw new Error("Split this catalogue into smaller PDFs before processing.");
    await progress(Math.min(99, Math.floor(100 * page / pages)));
  }
  return { pages, candidates };
}
