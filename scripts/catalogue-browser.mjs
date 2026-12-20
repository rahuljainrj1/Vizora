import "./build-catalogue.mjs";
import { score } from "./catalogue-browser-score.mjs";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
const server = createServer(async (req, res) => {
  if (req.url === "/favicon.ico") return res.writeHead(204).end();
  if (req.url === "/") return res.end("<!doctype html>");
  if (!/^\/catalogue-engine\/[\w./-]+$/.test(req.url) || req.url.includes(".."))
    return res.writeHead(404).end();
  try {
    res.setHeader(
      "Content-Type",
      req.url.endsWith(".js")
        ? "text/javascript"
        : req.url.endsWith(".wasm")
          ? "application/wasm"
          : "application/octet-stream",
    );
    res.end(await readFile("public" + req.url));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, "127.0.0.1");
await once(server, "listening");
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome" });
  const tab = await browser.newPage();
  tab.on("pageerror", (e) => console.error(e.message));
  tab.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 200));
  });
  await tab.goto("http://127.0.0.1:" + server.address().port);
  const dir = "tmp/client-benchmark";
  const capture = process.env.CATALOGUE_CAPTURE === "1";
  if (capture) {
    await mkdir(dir + "/crops", { recursive: true });
    await tab.exposeFunction("saveCrop", (file, page, index, bytes) => {
      if (!/^[\w.-]+\.pdf$/.test(file) || !Number.isInteger(page) || !Number.isInteger(index))
        throw Error("Invalid crop");
      return writeFile(
        dir + "/crops/" + file + "-" + page + "-" + index + ".jpg",
        Buffer.from(bytes, "base64"),
      );
    });
  }
  const source = process.env.CATALOGUE_PDF_DIR ?? "samples";
  const reference = process.env.CATALOGUE_TRUTH_JSON
    ? JSON.parse(await readFile(process.env.CATALOGUE_TRUTH_JSON, "utf8"))
    : null;
  const results = [];
  await mkdir(dir, { recursive: true });
  for (const file of (await readdir(source)).filter(
    (f) => f.endsWith(".pdf") && f.includes(process.argv[2] ?? ""),
  )) {
    const bytes = (await readFile(source + "/" + file)).toString("base64");
    const pages = process.argv[3]?.split(",").map(Number);
    const result = await tab.evaluate(
      ({ bytes, pages, file, capture }) =>
        new Promise((resolve, reject) => {
          const worker = new Worker("/catalogue-engine/extract.js", { type: "module" });
          const results = [];
          const exports = [];
          worker.onerror = (e) => reject(Error(e.message));
          worker.onmessage = ({ data }) => {
            if (data.error) {
              worker.terminate();
              reject(Error(data.error));
            } else if (data.done) {
              worker.terminate();
              Promise.all(exports).then(() => resolve(results), reject);
            } else if (data.layout) {
              const { records, issues, images } = data.result;
              if (capture)
                images.forEach(([image], i) => {
                  if (!image) return;
                  exports.push(
                    new Promise((res, rej) => {
                      const reader = new FileReader();
                      reader.onerror = () => rej(reader.error);
                      reader.onload = () =>
                        window
                          .saveCrop(file, data.layout.page, i, reader.result.split(",")[1])
                          .then(res, rej);
                      reader.readAsDataURL(image);
                    }),
                  );
                });
              results.push({
                ...data.layout,
                records,
                issues,
                sizes: images.map((a) => a.map((b) => b.size)),
              });
            }
          };
          worker.postMessage({
            benchmark: true,
            buffer: Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)).buffer,
            pages,
          });
        }),
      { bytes, pages, file, capture },
    );
    await writeFile(dir + "/" + file + (pages ? ".subset" : "") + ".json", JSON.stringify(result));
    if (!pages) {
      const metrics = score(file, result, reference ? (reference[file]?.records ?? []) : undefined);
      results.push({ ...metrics, layout: reference?.[file]?.layout });
      await writeFile(dir + "/" + file + ".score.json", JSON.stringify(metrics, null, 2));
      console.log(file, "annotated checks", metrics.passed, "/", metrics.expected);
      if (
        metrics.passed <
        ({ "02_tile-catalogue_grid.pdf": 18, "05_decor-swatch-sheet.pdf": 36, "kitchenbook-2.pdf": 70 }[
          file
        ] ?? 0)
      )
        process.exitCode = 1;
    }
    console.log(
      file,
      result.length,
      result.flatMap((p) => p.records).length,
      result.flatMap((p) => p.records).filter((r) => r.eligible).length,
      result.filter((p) => p.issues.length).map((p) => p.page),
    );
  }
  if (reference && process.env.CATALOGUE_REGRESSION === "1") {
    // A bounded regression corpus cannot satisfy the independent release gate.
    const failed = Object.keys(reference).filter((file) => {
      const row = results.find((r) => r.file === file);
      return !row?.expected || row.failedPages.length || row.precision < .98 || row.annotatedPassRate < .9;
    });
    await writeFile(dir + "/regression.json", JSON.stringify({ failed, results }, null, 2));
    if (!results.length || failed.length) process.exitCode = 1;
  } else if (reference) {
    const groups = ["grid", "swatch", "technical", "table", "editorial"];
    const summary = groups.map((layout) => {
      const rows = results.filter((r) => r.layout === layout);
      const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
      const rate = sum("passed") / sum("expected"),
        precision = sum("matches") / sum("detected"),
        recall = sum("matches") / sum("expected");
      return {
        layout,
        documents: rows.length,
        rate,
        precision,
        recall,
        pass: rate >= 0.9 && precision >= 0.98 && recall >= 0.95,
      };
    });
    console.table(summary);
    await writeFile(dir + "/holdout.json", JSON.stringify({ summary, results }, null, 2));
    if (
      results.length < 30 ||
      results.some((r) => !groups.includes(r.layout) || !r.expected || r.failedPages.length) ||
      summary.some((g) => !g.pass)
    )
      process.exitCode = 1;
  }
} finally {
  server.close();
  await browser?.close();
}
