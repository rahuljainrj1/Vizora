// Synthetic geometry regression cases. No supplier outputs are used as labels.
import PDFDocument from "@react-pdf/pdfkit";
import sharp from "sharp";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { score } from "./catalogue-browser-score.mjs";
const dir = "tmp/client-benchmark/layouts",
  file = "layout-variants.pdf";
await mkdir(dir, { recursive: true });
const doc = new PDFDocument({ autoFirstPage: false, margin: 0 });
const chunks = [];
doc.on("data", (data) => chunks.push(data));
const labels = [];
for (let index = 0; index < 60; index++) {
  const page = index + 1,
    group = Math.floor(index / 12),
    k = index % 12,
    w = [595, 800, 1000][k % 3],
    h = [842, 700, 780, 1000][Math.floor(k / 3)];
  doc.addPage({ size: [w, h], margin: 0 });
  const say = (s, x, y) =>
    doc.fontSize(Math.min(w, h) * 0.012).text(s, (x * w) / 1000, (y * h) / 1000, { lineBreak: false });
  const rows = 2 + (k % 3),
    cols = 2 + Math.floor(k / 3),
    left = 28 + k * 1.5;
  const records = [];
  labels.push(records);
  say(["Stone Tiles", "Timber Surfaces", "Door Hardware", "Floor Tiles", "Price List"][group], left, 23);
  if (group === 4) {
    const headings = ["SKU", "Name", "Price", "Size", "Finish"];
    for (let j = 0; j < 5; j++) {
      const field = (j + k) % 5,
        x = left + j * 182;
      say(headings[field], x, 90);
      for (let i = 0; i < rows * cols; i++) {
        const values = ["H" + page + "-" + i, "Cabinet handle " + i, "$" + (21 + i), "100 mm", "Matt"];
        say(values[field], x, 135 + i * 38);
        if (!j)
          records.push({
            page,
            sku: values[0],
            name: values[1],
            attributes: { price: String(21 + i), currency: "USD", dimensions: "100 mm", finish: "Matt" },
          });
      }
    }
    continue;
  }
  for (let i = 0; i < rows * cols; i++) {
    const x = left + (i % cols) * (930 / cols),
      y = 88 + Math.floor(i / cols) * (870 / rows),
      a = (930 / cols) * (group === 2 ? 0.4 : 0.83),
      b = 870 / rows - 112;
    const image = await sharp({
      create: { width: 100, height: 80, channels: 3, background: { r: 40 + i * 8, g: 55 + k * 10, b: 100 } },
    })
      .jpeg()
      .toBuffer();
    doc.image(image, (x * w) / 1000, (y * h) / 1000, { width: (a * w) / 1000, height: (b * h) / 1000 });
    const sku = String(10000 + page * 100 + i),
      name = "Oak " + sku;
    const row = { page, sku, name, photo: [x, y, x + a, y + b] };
    records.push(row);
    if (group === 2) {
      say("H" + sku, x + a + 7, y + 10);
      say(name, x + a + 7, y + 36);
      row.sku = "H" + sku;
    } else if (group === 1) {
      say(sku + " MT", x, y + b + 8);
      say(name, x, y + b + 32);
      row.attributes = { finish: "MT" };
    } else {
      say(name, x, y + b + 6);
      say((group === 3 ? "Model" : "Code") + ": " + sku, x, y + b + 26);
      say("Finish: Matt", x, y + b + 47);
      say("Size: 100 mm", x, y + b + 68);
      say("$" + (100 + i), x, y + b + 87);
      row.attributes = { price: String(100 + i), currency: "USD", finish: "Matt", dimensions: "100 mm" };
    }
  }
}
const done = new Promise((resolve) => doc.on("end", resolve));
doc.end();
await done;
await writeFile(dir + "/" + file, Buffer.concat(chunks));
await writeFile(dir + "/expected.json", JSON.stringify(labels));
if (process.argv.includes("--score")) {
  const pages = JSON.parse(await readFile("tmp/client-benchmark/" + file + ".json"));
  const scores = labels.map((rows, i) => score(file, [pages[i]], rows));
  console.log(
    "Perfect pages",
    scores.filter((s) => s.expected === s.passed && !s.unmatched.length).length,
    "of",
    labels.length,
  );
  console.log(
    scores
      .filter((s) => s.failures.length)
      .slice(0, 3)
      .map((s) => s.failures[0]),
  );
  if (scores.some(s=>s.expected!==s.passed || s.unmatched.length || s.failedPages.length)) process.exitCode=1;
  await writeFile(dir + "/scores.json", JSON.stringify(scores));
}
