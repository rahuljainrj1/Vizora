import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

const exec = promisify(execFile);
const run = async (bin, args) => (await exec(bin, args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 })).stdout;
const attrs = raw => Object.fromEntries([...raw.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
const unescapeXml = text => text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");

export async function extractGeometry(input, work, page) {
  const bboxFile = join(work, `bbox-${page}.html`);
  await exec("pdftotext", ["-f", String(page), "-l", String(page), "-bbox-layout", input, bboxFile], { timeout: 60_000 });
  const html = await readFile(bboxFile, "utf8");
  const pdfInfo = await run("pdfinfo", ["-f", String(page), "-l", String(page), input]);
  const rotation = Number(pdfInfo.match(/^Page\s+\d+\s+rot:\s+(\d+)/m)?.[1] ?? pdfInfo.match(/^Page rot:\s+(\d+)/m)?.[1] ?? 0);
  const size = pdfInfo.match(/^Page size:\s+([\d.]+) x ([\d.]+)/m);
  const words = [...html.matchAll(/<word\b([^>]*)>([\s\S]*?)<\/word>/g)].map(([, raw, content]) => {
    const a = attrs(raw); return { text: unescapeXml(content), bbox: [Number(a.xMin), Number(a.yMin), Number(a.xMax), Number(a.yMax)], fontSize: null, weight: null };
  }).filter(w => w.bbox.every(Number.isFinite));
  const lines = [...html.matchAll(/<line\b[^>]*>([\s\S]*?)<\/line>/g)].map(([, content]) => {
    const bounds = [...content.matchAll(/<word\b([^>]*)>/g)].map(([, raw]) => attrs(raw)).map(a => [Number(a.xMin), Number(a.yMin), Number(a.xMax), Number(a.yMax)]);
    return { text: unescapeXml(content.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(), bbox: bounds.length ? [Math.min(...bounds.map(b=>b[0])), Math.min(...bounds.map(b=>b[1])), Math.max(...bounds.map(b=>b[2])), Math.max(...bounds.map(b=>b[3]))] : [NaN,NaN,NaN,NaN], words: [] };
  }).filter(l => l.bbox.every(Number.isFinite));
  for (const word of words) {
    let line = lines.find(item => word.bbox[1] >= item.bbox[1] - 1 && word.bbox[3] <= item.bbox[3] + 1);
    if (!line) { line = { text: "", bbox: [...word.bbox], words: [] }; lines.push(line); }
    line.words.push(word);
  }
  const prefix = join(work, `layout-${page}`);
  const xmlFile = `${prefix}.xml`;
  await run("pdftohtml", ["-q", "-xml", "-zoom", "1", "-f", String(page), "-l", String(page), input, xmlFile]);
  const xml = await readFile(xmlFile, "utf8");
  const pageTag = xml.match(/<page\b([^>]*)>/); const pa = pageTag ? attrs(pageTag[1]) : {};
  const images = [...xml.matchAll(/<image\b([^>]*)\/?\s*>/g)].map(([, raw]) => {
    const a = attrs(raw); const left = Number(a.left ?? a.x), top = Number(a.top ?? a.y);
    const width = Number(a.width), height = Number(a.height);
    return { src: a.src, bbox: [Math.min(left, left + width), Math.min(top, top + height), Math.max(left, left + width), Math.max(top, top + height)] };
  }).filter(x => x.bbox.every(Number.isFinite));
  const blocks = lines.map(line => ({ text: line.text, bbox: line.bbox, words: line.words }));
  const width = Number(pa.width), height = Number(pa.height);
  return { page, pageSize: { width: Number.isFinite(width) ? width : +(size?.[1] ?? 0), height: Number.isFinite(height) ? height : +(size?.[2] ?? 0) }, rotation, words, lines, blocks, images };
}
