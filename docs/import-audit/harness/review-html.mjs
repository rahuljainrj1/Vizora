// Renders runs/<pdf>/review.html from result.json. Output is a single static HTML file:
// no <script>, no remote CSS/fonts/images. Images are referenced by relative path inside
// the run folder. All extracted text is HTML-escaped because it comes from untrusted PDFs.

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const baseName = value => String(value ?? "").split("/").pop();
const percent = value => typeof value === "number" ? Math.round(value * 100) + "%" : "–";
const short = sha => sha ? sha.slice(0, 12) : "–";

const css = `
:root { color-scheme: light dark; --bd: #8884; --mut: #777; --warn: #b45309; --bad: #b91c1c; --ok: #15803d; }
body { font: 14px/1.45 system-ui, sans-serif; margin: 0 auto; max-width: 1180px; padding: 1.2rem; }
h1 { font-size: 1.3rem; margin: 0 0 .3rem; } h2 { font-size: 1.05rem; margin: 0; }
table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid var(--bd); padding: .25rem .5rem; text-align: left; vertical-align: top; }
th { font-weight: 600; } .mut { color: var(--mut); } .warn { color: var(--warn); } .bad { color: var(--bad); } .ok { color: var(--ok); }
section.page { border: 1px solid var(--bd); border-radius: 8px; margin: 1rem 0; padding: .8rem; }
.row { display: flex; gap: 1rem; align-items: flex-start; flex-wrap: wrap; }
.preview img { max-width: 480px; width: 100%; border: 1px solid var(--bd); }
.cands { flex: 1; min-width: 320px; }
details { border: 1px solid var(--bd); border-radius: 6px; padding: .4rem .6rem; margin: .5rem 0; }
summary { cursor: pointer; font-weight: 600; }
.cand { border-top: 1px dashed var(--bd); margin-top: .6rem; padding-top: .6rem; }
.thumbs { display: flex; gap: .5rem; flex-wrap: wrap; margin: .3rem 0; }
.thumb { border: 1px solid var(--bd); padding: 3px; font-size: 11px; width: 120px; }
.thumb.chosen { border: 2px solid var(--ok); } .thumb img { width: 100%; height: 90px; object-fit: contain; display: block; background: #8882; }
pre { white-space: pre-wrap; font-size: 12px; background: #8881; padding: .4rem; max-height: 9rem; overflow: auto; }
.badge { display: inline-block; border: 1px solid var(--bd); border-radius: 10px; padding: 0 .5rem; font-size: 12px; margin-right: .3rem; }
`;

function thumb(result, file, chosen) {
  const asset = (result.assets ?? []).find(item => item.kind === "image" && item.name === file);
  const size = asset?.width ? `${asset.width}×${asset.height} ${asset.format ?? ""}` : "size unknown";
  return `<div class="thumb${chosen ? " chosen" : ""}"><img src="images/${encodeURIComponent(file)}" alt="${escapeHtml(file)}" loading="lazy">
    <div>${escapeHtml(file)}</div><div class="mut">${escapeHtml(size)}<br>sha ${escapeHtml(short(asset?.sha256))}</div>${chosen ? '<div class="ok">chosen</div>' : ""}</div>`;
}

function candidateHtml(result, candidate, number) {
  const fields = Object.entries(candidate.fields ?? {}).filter(([, value]) => value !== null && value !== undefined && value !== "");
  const original = candidate.original ?? {};
  const chosen = candidate.image ? baseName(candidate.image) : null;
  const options = [...new Set((original.imageOptions ?? []).map(option => baseName(option.image)))].filter(name => name !== chosen);
  const scores = Object.entries(original.scores ?? {}).map(([key, value]) => `${escapeHtml(key)} ${percent(value)}`).join(" · ");
  return `<div class="cand"><div><strong>#${number}</strong>
    <span class="badge">confidence: ${escapeHtml(original.confidence ?? "?")}</span><span class="badge">${escapeHtml(original.method ?? "?")}</span>
    ${(original.failedFields ?? []).length ? `<span class="badge bad">failed fields: ${escapeHtml(original.failedFields.join(", "))}</span>` : ""}</div>
    <table><tbody>${fields.map(([key, value]) => `<tr><th>${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`).join("") ||
      '<tr><td class="mut">No fields extracted</td></tr>'}</tbody></table>
    <div class="mut">scores: ${scores || "–"}</div>
    <div><strong>Chosen image</strong></div>
    <div class="thumbs">${chosen ? thumb(result, chosen, true) :
      '<span class="warn">None associated. The extractor only attaches an image when its association confidence reaches the high threshold.</span>'}</div>
    ${options.length ? `<div><strong>Other images found on this page</strong></div><div class="thumbs">${options.map(name => thumb(result, name, false)).join("")}</div>` : ""}
    ${original.evidence ? `<div class="mut">Evidence text</div><pre>${escapeHtml(String(original.evidence).slice(0, 600))}</pre>` : ""}</div>`;
}

export function renderReview(result) {
  const summaries = result.pageSummaries ?? [];
  const byPage = (result.products ?? []).reduce((map, candidate) => {
    map.set(candidate.page, [...(map.get(candidate.page) ?? []), candidate]);
    return map;
  }, new Map());
  const pages = Array.from({ length: result.pages ?? 0 }, (_, index) => index + 1);
  const rows = pages.map(page => {
    const summary = summaries.find(item => item.page === page) ?? {};
    const count = (byPage.get(page) ?? []).length;
    const flag = summary.issues?.length ? '<span class="bad">issues</span>' :
      !count && (summary.textLayerAlnumChars ?? 0) > 200 ? '<span class="warn">text but no candidates</span>' : "";
    return `<tr><td><a href="#p${page}">${page}</a></td><td>${escapeHtml(summary.method ?? "–")}</td>
      <td>${summary.textLayerAlnumChars ?? "–"}</td><td>${count}</td><td>${flag}</td></tr>`;
  }).join("");

  const sections = pages.map(page => {
    const summary = summaries.find(item => item.page === page) ?? {};
    const candidates = byPage.get(page) ?? [];
    const preview = result.previews?.[page];
    return `<section class="page" id="p${page}"><h2>Page ${page}
      <span class="badge">${escapeHtml(summary.method ?? "no candidates")}</span>
      <span class="badge">text-layer chars: ${summary.textLayerAlnumChars ?? "–"}</span>
      <span class="badge">candidates: ${candidates.length}</span></h2>
      ${(summary.issues ?? []).map(issue => `<div class="bad">Issue (${escapeHtml(issue.step)}): ${escapeHtml(issue.reason)}</div>`).join("")}
      <div class="row"><div class="preview">${preview ? `<img src="previews/${encodeURIComponent(preview)}" alt="Page ${page} preview" loading="lazy">` :
        '<div class="warn">No preview saved for this page.</div>'}</div>
      <div class="cands"><p class="mut">Count the products on the preview first, then open the extractor's answer.</p>
      <details><summary>Show extractor output (${candidates.length} candidate${candidates.length === 1 ? "" : "s"})</summary>
      ${candidates.map((candidate, index) => candidateHtml(result, candidate, index + 1)).join("") || '<p class="mut">Nothing extracted from this page.</p>'}
      </details></div></div></section>`;
  }).join("");

  const hints = JSON.stringify(result.hints ?? {});
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Review: ${escapeHtml(result.input)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>
<h1>Import review: ${escapeHtml(result.input)}</h1>
<p class="mut">${result.pages} pages · ${(result.products ?? []).length} candidates · ${(result.assets ?? []).filter(asset => asset.kind === "image").length} images saved ·
 ${Math.round((result.durationMs ?? 0) / 100) / 10}s · hints ${escapeHtml(hints)} · generated ${escapeHtml(result.generatedAt)}</p>
<p>To build ground truth: for each page you label, write <em>every</em> product on it (or <code>"products": []</code> if it has none) into the ground-truth file.
Pages you do not list are ignored when scoring. For images, use the filename shown under each thumbnail, or <code>"none"</code>.</p>
<table><thead><tr><th>Page</th><th>Method</th><th>Text-layer chars</th><th>Candidates</th><th>Flag</th></tr></thead><tbody>${rows}</tbody></table>
${sections}</body></html>
`;
}
