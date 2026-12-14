import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, rm, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { extractPage, fieldsSchema } from "../lib/catalogue/model.mjs";

import { captionedAccessories, classifyProduct, confidenceBand, defaultThresholds, groupProductVariants, groupRepeatedProducts, railingHeader, railingSheet, technicalAccessories, technicalSheet } from "../lib/catalogue/identification.mjs";
import { extractGeometry, classifyPage, groupCells } from "../lib/catalogue/layout/index.mjs";

const execute = promisify(execFile);

export function confidenceThresholds(environment = process.env) {
  const medium = Number(environment.CATALOGUE_CONFIDENCE_MEDIUM ?? defaultThresholds.medium);
  const high = Number(environment.CATALOGUE_CONFIDENCE_HIGH ?? defaultThresholds.high);
  if (!(0 < medium && medium < high && high <= 1)) throw new Error("Invalid catalogue confidence thresholds.");
  return { medium, high };
}

function positionedElements(xml, tag) {
  return [...xml.matchAll(new RegExp(`<${tag} ([^>]+)>`, "g"))].map(match => {
    const attributes = Object.fromEntries([...match[1].matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    return { ...attributes, top: +attributes.top, left: +attributes.left,
      width: +attributes.width, height: +attributes.height, end: match.index + match[0].length };
  });
}

async function matchedImages(input, work, page, matches) {
  // Avoid decoding scanned full-page images or pages with unusually large assets.
  const listed = await poppler("pdfimages", ["-f", String(page), "-l", String(page), "-list", input]);
  const rows = listed.trim().split("\n").slice(2).map(line => line.trim().split(/\s+/));
  const pixels = rows.map(row => +row[3] * +row[4]);
  if (!rows.length || rows.length > 150 || pixels.some(area => area > 12_000_000) ||
    pixels.reduce((total, area) => total + area, 0) > 24_000_000) return { assigned: new Map(), options: [] };
  const prefix = "layout-" + page;
  const xmlFile = join(work, prefix + ".xml");
  await poppler("pdftohtml", ["-q", "-xml", "-zoom", "1", "-f", String(page), "-l", String(page), input, xmlFile]);
  const xml = await readFile(xmlFile, "utf8");
  const bounds = positionedElements(xml, "page")[0];
  if (!bounds) return { assigned: new Map(), options: [] };
  const images = positionedElements(xml, "image").filter(image => image.width >= 45 && image.height >= 45 &&
    image.width * image.height < bounds.width * bounds.height * 0.6 && image.src);
  const text = positionedElements(xml, "text").map(box => ({
    ...box, content: xml.slice(box.end, xml.indexOf("</text>", box.end)).replace(/<[^>]*>/g, "")
      .replace(/&amp;/g, "&").replace(/&apos;/g, "'").replace(/&quot;/g, '"').trim().toLowerCase(),
  })).filter(box => box.content);
  // Poppler can split a heading or SKU into adjacent font runs.
  const combined = text.flatMap((box, index) => {
    const next = text[index + 1];
    if (!next || Math.abs(box.top - next.top) > 6 || Math.abs(next.left - box.left - box.width) > 10) return [];
    return [" ", ""].map(separator => ({ ...box, width: next.left + next.width - box.left,
      content: box.content + separator + next.content }));
  });
  const anchors = matches.map(({ fields }) => [...text, ...combined].filter(box =>
    [fields.sku, fields.name, fields.sku && `${fields.name} ${fields.sku}`,
      fields.model && fields.productType && fields.name?.split(" - ")[0]].filter(Boolean).some(value =>
      box.content === value.toLowerCase() || box.content.endsWith(": " + value.toLowerCase()))));
  const embedded = image => {
    const file = basename(image.src);
    const format = /\.jpe?g$/i.test(file) ? "jpeg" : /\.png$/i.test(file) ? "png" : null;
    return format && file.startsWith(prefix + "-")
      ? { file: join(work, file), score: 0.87, metadata: { format, textureStatus: "unprepared" } } : null;
  };
  // Ambiguous text anchors or competing nearby images need manual review.
  const rankings = anchors.map(boxes => {
    const ranked = images.flatMap(image => {
      const distances = boxes.flatMap(box => {
        const overlap = Math.min(image.left + image.width, box.left + box.width) - Math.max(image.left, box.left);
        const gap = Math.max(box.top - image.top - image.height, image.top - box.top - box.height);
        if (overlap > 0 && gap >= 0 && gap <= Math.min(65, bounds.height * 0.09)) return [gap];
        const right = image.left - (box.left + box.width);
        const offset = image.top - box.top;
        if (right >= 0 && right < bounds.width * 0.18 && offset >= -10 && offset <= 45) {
          return [Math.abs(offset) + right * 0.25];
        }
        return [];
      });
      return distances.length ? [{ image, distance: Math.min(...distances) }] : [];
    }).sort((left, right) => left.distance - right.distance);
    return ranked;
  });
  const assigned = new Map(rankings.flatMap(([best, alternative], index) => {
    if (!best || alternative && alternative.distance - best.distance < 8 ||
      rankings.some((ranked, other) => other !== index &&
        ranked.some(entry => entry.image === best.image && entry.distance < best.distance + 8))) return [];
    const asset = embedded(best.image);
    return asset ? [[index, asset]] : [];
  }));
  return { assigned, options: [...new Map([...assigned.values(), ...images.map(embedded).filter(Boolean)]
    .map(option => [option.file, option])).values()].slice(0, 24) };
}

async function poppler(binary, args) {
  const { stdout } = await execute(binary, args, { maxBuffer: 12 * 1024 * 1024, timeout: 60_000 });
  return stdout;
}

async function readScannedPage(input, work, page, crop = [], mode = "11") {
  const prefix = join(work, "ocr-" + page);
  const image = prefix + ".png";
  try {
    await poppler("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to", "2800",
      ...crop, "-gray", "-png", "-singlefile", input, prefix]);
    try {
      const { stdout } = await execute("tesseract", [basename(image), "stdout", "-l", "eng", "--psm", mode], {
        cwd: work,
        timeout: 45_000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, OMP_THREAD_LIMIT: "1" },
      });
      if (crop.length) return { text: stdout };
      const png = await readFile(image);
      return { text: stdout, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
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

function catalogueSections(pageTexts) {
  const sections = new Set();
  for (const text of pageTexts.slice(0, 5)) {
    const contents = /(?:^|\n)\s*contents[^\S\n]*\n((?:[ \t]*\d{1,3}[ \t]+[^\n]+\n){3,})/i.exec(text);
    for (const entry of contents?.[1].trim().split("\n") ?? []) {
      sections.add(entry.trim().toLowerCase().replace(/\s+/g, " "));
    }
  }

  const results = new Map();
  const seen = new Set();
  for (const [index, text] of pageTexts.entries()) {
    const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
    const caption = /^([\p{L}\d][\p{L}\d -]{0,59})\s+\|\s+(.{3,250})$/u.exec(lines[0] ?? "");
    const header = /^(\d{1,3})\s+(.+?)(?:\s{3,}|$)/.exec(lines[0] ?? "");
    const name = (caption?.[1] ?? header?.[2])?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    const confirmed = caption
      ? [...sections].some(entry => entry.replace(/^\d+ /, "") === key)
      : sections.has(header[1] + " " + key) && lines.slice(1).some(line => line.toLowerCase() === key);
    if (!confirmed) continue;
    results.set(index, { fields: { name }, evidence: lines[0], brochure: true });
    seen.add(key);
  }
  return results;
}

export async function extractPdf(input, work, hints, persist, progress, { onIssue, checkpoints = {}, savePage, deadline = Infinity, engine = "geometry" , onPageTiming, onLayoutDebug } = {}) {
  const info = await poppler("pdfinfo", [input]);
  const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
  if (!pages || pages > 300) throw new Error("Use an unlocked PDF with 1–300 pages.");
  // Fall back to independent reads if a damaged page or output limit defeats the whole-document read.
  const text = await poppler("pdftotext", ["-layout", input, "-"]).catch(() => null);
  if (pages === 1 && /^\s*[^\n]+\.pdf[ \t]+\d+\s*\/\s*(?:[2-9]|\d{2,})[ \t]+\d+%\s*$/im.test(text ?? "")) {
    throw new Error("This PDF is a printout of a PDF viewer. Download the original catalogue from the viewer and upload that file.");
  }
  const pageTexts = text?.split("\f") ?? [];
  const sections = catalogueSections(pageTexts);
  const candidates = [];
  const issues = [];
  const previews = {};
  const pageTypes = {};
  const thresholds = confidenceThresholds();
  const report = issue => {
    issues.push(issue);
    onIssue?.(issue);
  };
  for (let index = 0; index < pages; index++) {
    const pageStartedAt = Date.now();
    if (Date.now() >= deadline) throw new Error("Processing time limit reached. Retry to continue from saved pages.");
    const page = index + 1;
    const percent = Math.min(99, Math.floor(100 * page / pages));
    const checkpoint = checkpoints[page];
    if (checkpoint?.preview) {
      previews[page] = checkpoint.preview;
      candidates.push(...checkpoint.candidates);
      if (candidates.length > 2000) throw new Error("Split this catalogue into smaller PDFs before processing.");
      continue;
    }
    const start = candidates.length;
    const issuesBeforePage = issues.length;
    try {
      const prefix = join(work, "preview-" + page);
      try {
        await poppler("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to", "1100", "-jpeg", "-singlefile", input, prefix]);
        previews[page] = await persist("source", "page-" + page + ".jpg", await readFile(prefix + ".jpg"), "image/jpeg");
      } catch (error) {
        report({ page, step: "preview", reason: error.message });
      } finally {
        await rm(prefix + ".jpg", { force: true });
      }
      const pageText = pageTexts[index] ?? await poppler("pdftotext", ["-f", String(page), "-l", String(page), "-layout", input, "-"]);
      let matches = [];
      let layoutMatches = false;
      let layout = null;
      let layoutInfo = null;
      if (engine === "geometry") {
        layout = await extractGeometry(input, work, page);
        const classification = classifyPage(layout);
        pageTypes[page] = classification;
        layoutInfo = { page, ...classification, counts: { words: layout.words.length, images: layout.images.length }, clusters: 0, rejected: [] };
        // A labelled sheet with a specific identifier outranks generic image-count heuristics.
        const labelled = extractPage(pageText);
        if (labelled.some(item => item.fields.sku && item.fields.name)) matches = labelled;
        else if (["product-grid", "swatch-grid"].includes(classification.type)) {
          const grouping = groupCells(layout);
          const cells = grouping.cells;
          layoutInfo.clusters = cells.length + grouping.rejected.length;
          layoutInfo.rejected = grouping.rejected.map(item => ({ text: item.text ?? null, bbox: item.image.bbox, src: item.image.src, reason: item.reason }));
          if (cells.length >= 1) {
            layoutMatches = true;
            matches = cells.filter(cell => cell.fields.name).map((cell, ordinal) => ({
              fields: cell.fields, evidence: cell.text, layoutCell: cell, layoutType: classification.type, layoutOrdinal: ordinal,
            }));
          }
        } else if (layout.images.length) {
          layoutInfo.clusters = layout.images.length;
          layoutInfo.rejected = layout.images.map(image => ({ bbox: image.bbox, src: image.src, reason: `page-type-${classification.type}-does-not-enter-cell-grouping` }));
        }
        onLayoutDebug?.(layoutInfo);
      }
      let method = "pdf-text";
      if (!matches.length) matches = extractPage(pageText);
      const sheet = !matches.length && technicalSheet(pageText, pageTexts[index + 1]);
      if (sheet) matches = [sheet];
      if (!matches.length && index > 0 && technicalSheet(pageTexts[index - 1], pageText)?.continuation) {
        matches = technicalAccessories(pageText);
      }
      if (!matches.length && sections.has(index)) matches = [sections.get(index)];
      if (!matches.length && pageText.replace(/[^\p{L}\p{N}]/gu, "").length < 25) {
        method = "local-ocr";
        const scan = await readScannedPage(input, work, page);
        matches = extractPage(scan.text);
        if (!matches.length) {
          const railing = railingSheet(scan.text);
          if (railing) {
            const header = await readScannedPage(input, work, page, [
              "-x", String(Math.floor(scan.width * 0.042)), "-y", String(Math.floor(scan.height * 0.02)),
              "-W", String(Math.floor(scan.width * 0.64)), "-H", String(Math.floor(scan.height * 0.039)),
            ], "7");
            const sku = railingHeader(header.text);
            if (sku) {
              railing.fields.sku = sku;
              railing.evidence = header.text.trim() + "\n" + railing.evidence;
            }
            matches = [railing];
          } else {
            matches = captionedAccessories(scan.text);
          }
        }
        // Isolate the spec column when nearby illustrations interfere with OCR.
        if (!matches.length) {
          const column = await readScannedPage(input, work, page, ["-W", "1150"]);
          matches = extractPage(column.text);
        }
      }
      if (matches.length) {
        const preview = previews[page] ?? null;
        let images = { assigned: new Map(), options: [] };
        try {
          if (method === "pdf-text") {
            images = await matchedImages(input, work, page, matches);
            // A single generic page heading does not reliably identify its illustration.
            if (matches.length === 1 && !sheet) images.assigned.clear();
          }
        } catch (error) {
          report({ page, step: "image", reason: error.message });
        }
        const savedImages = new Map();
        for (const [index, option] of images.options.entries()) {
          try {
            const format = option.metadata.format;
            const path = await persist("image", `page-${page}-asset-${index}.${format}`, await readFile(option.file), "image/" + format);
            savedImages.set(option.file, path);
          } catch {
            report({ page, step: "image", reason: "An embedded image could not be saved." });
          } finally {
            await rm(option.file, { force: true });
          }
        }
        for (const [matchOrdinal, match] of matches.entries()) {
          const ordinal = match.layoutOrdinal ?? matchOrdinal;
          const parsed = fieldsSchema.safeParse(match.fields);
          const failedFields = parsed.success ? [] : [...new Set(parsed.error.issues.map(issue => issue.path[0]))];
          if (failedFields.length) report({ page, ordinal, step: "fields",
            reason: "Could not store extracted fields: " + failedFields.join(", ") });
          const original = parsed.success ? parsed.data : fieldsSchema.parse(Object.fromEntries(
            Object.entries(match.fields).filter(([field]) => !failedFields.includes(field)),
          ));
          const fields = { ...original };
          const category = classifyProduct(original);
          const categoryScore = category?.score ?? (original.category ? 0.45 : 0);
          const identification = match.brochure ? 0.4 : original.name && original.sku ? 0.93 : 0.65;
          const textScore = method === "local-ocr" ? 0.65 : 0.9;
          fields.brand ??= hints.brand ?? null;
          fields.collection ??= hints.collection ?? null;
          if (category && categoryScore >= thresholds.medium) {
            fields.category = category.category;
            fields.subcategory = category.subcategory;
            fields.productType ??= category.subcategory;
          } else {
            fields.category = null;
          }
          fields.tags ??= [...new Set([fields.material, fields.finish, fields.colour].filter(Boolean))].join(", ").slice(0, 500) || null;
          let image = null;
          let asset = {};
          let imageScore = 0;
          const embedded = images.assigned.get(ordinal);
          if (embedded && savedImages.has(embedded.file)) {
            image = savedImages.get(embedded.file);
            imageScore = embedded.score;
            asset = { ...embedded.metadata, sourcePage: page, associationConfidence: confidenceBand(imageScore, thresholds) };
          }
          const imageOptions = Array.from(savedImages.values(), image => ({ page, image }));
          const fieldScores = Object.fromEntries(Object.entries(fields).map(([key, value]) =>
            [key, !value ? 0 : key === "category" || key === "subcategory" ? categoryScore :
              key === "price" && !/^\d+(?:\.\d+)?$/.test(value) ||
              key === "dimensions" && !/\d.*[x×].*\d/i.test(value) ? 0.45 :
              value === original[key] ? textScore : 0.45]));
          const scores = {
            identification: method === "local-ocr" ? Math.min(identification, textScore) : identification,
            category: categoryScore, name: original.name ? Math.min(identification, textScore) : 0,
            sku: original.sku ? textScore : 0, image: imageScore,
            attributes: Object.entries(original).some(([key, value]) => !["name", "sku", "category", "subcategory"].includes(key) && value) ? textScore : 0,
          };
          const confidence = confidenceBand(Math.min(scores.identification, scores.category, scores.name, scores.sku, scores.image, scores.attributes), thresholds);
          const associatedImage = imageScore >= thresholds.high ? image : null;
          candidates.push({ page, ordinal, preview, image: associatedImage, asset: associatedImage ? asset : {}, fields,
            original: { fields: original, evidence: match.evidence, confidence, method, scores, fieldScores, thresholds,
              ...(engine === "geometry" ? { layout: { pageType: match.layoutType ?? (layout ? classifyPage(layout).type : null), provenance: Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null).map(([key]) => [key, {
                page, bbox: match.layoutCell?.labelLines?.[0]?.bbox ?? match.layoutCell?.bbox ?? null,
                source: ["productType", "category"].includes(key) && fields[key] !== original[key] ? "rule" : "text-layer" }])) } } : {}),
              imageOptions, failedFields,
              reviewPriority: confidence === "low" ? 0 : confidence === "medium" ? 1 : 2,
              sources: [{ page, ordinal, method, evidence: match.evidence, fields: original, image },
                ...(match.continuation ? [{ page: page + 1, ordinal: 0, method: "pdf-text", evidence: match.continuation }] : [])],
              categoryHint: hints.category ?? null } });
        }
      }
    } catch (error) {
      report({ page, step: error.message.startsWith("Local OCR") ? "ocr" : "text", reason: error.message });
    }
    for (const name of await readdir(work)) {
      if (name === `layout-${page}.xml` || name.startsWith(`layout-${page}-`)) await rm(join(work, name), { force: true });
    }
    if (candidates.length > 2000) throw new Error("Split this catalogue into smaller PDFs before processing.");
    onPageTiming?.({ page, engine, durationMs: Date.now() - pageStartedAt });
    if (savePage && issues.length === issuesBeforePage) {
      await savePage(page, { candidates: candidates.slice(start), preview: previews[page] }, percent);
    } else {
      await progress(percent);
    }
  }
  return { pages, previews, candidates: groupProductVariants(groupRepeatedProducts(candidates)), issues, engine, pageTypes };
}
