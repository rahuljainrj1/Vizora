import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { defaultThresholds } from "../identification.mjs";
import { ollama } from "./runtime.mjs";
import { prepare } from "./page.mjs";
import { buildRecords } from "./records.mjs";

const normalize = value => value?.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const actionable = c=>["product","variant"].includes(c.original.classification);

export function reconcile(input) {
  const rows=structuredClone(input);
  const absorbed=new Set();
  const products=rows.filter(actionable);
  for (const row of rows) {
    const {fields:f,original:o}=row;
    if (o.classification==="uncertain" || !(f.sku || f.model)) continue;
    const related=products.filter(p=>p!==row && p.page!==row.page && !absorbed.has(p) &&
      (normalize(f.sku) && normalize(f.sku)===normalize(p.fields.sku) ||
       !f.sku && f.model && normalize(f.model)===normalize(p.fields.model) && f.name && normalize(f.name)===normalize(p.fields.name)));
    const eligible=related.filter(p=>Object.entries(f).every(([key,value])=>
      !value || !p.fields[key] || normalize(value)===normalize(p.fields[key])));
    if (eligible.length!==1 || related.length!==1) {
      if (related.length) o.warnings.push("Conflicting or ambiguous cross-page reference");
      continue;
    }
    const target=eligible[0];
    if (actionable(row) && (target.page>row.page || !f.sku || !f.name || !target.fields.name)) continue;
    for (const [key,value] of Object.entries(f)) if (value && !target.fields[key]) {
      target.fields[key]=target.original.fields[key]=value;
      target.original.fieldEvidence[key]={...o.fieldEvidence[key],page:row.page};
      target.original.fieldScores[key]=o.fieldScores[key];
      target.original.states[key]=o.states[key];
    }
    target.original.sources.push(...o.sources);
    target.original.imageOptions.push(...o.imageOptions);
    if (!target.image && row.image) {
      target.image=row.image;
      target.asset=row.asset;
      target.original.scores.image=o.scores.image;
    }
    target.original.confidence="low";
    target.original.reviewPriority=0;
    target.original.warnings.push("Verify combined source pages");
    absorbed.add(row);
  }
  // Preserve separately selectable variants and all their individual pictures.
  for (const row of products) {
    const {model,collection}=row.fields;
    if (!model) continue;
    const family=products.filter(p=>!absorbed.has(p) && p!==row && normalize(p.fields.model)===normalize(model) &&
      normalize(collection)===normalize(p.fields.collection) && p.fields.sku && p.fields.sku!==row.fields.sku);
    if (family.length) row.original.related=family.map(p=>({page:p.page,sku:p.fields.sku}));
  }
  return rows.filter(r=>!absorbed.has(r));
}

export function summarize(entries,candidates) {
  const pages=entries.map(e=>e.analysis);
  const kinds=pages.flatMap(p=>p.regions.map(r=>r.kind));
  const count=k=>kinds.filter(v=>v===k).length;
  const products=candidates.filter(actionable);
  const missing=keys=>products.filter(p=>!keys.some(k=>p.fields[k])).length;
  return {pagesProcessed:pages.length,pagesAnalysed:pages.filter(p=>!p.failed).length,
    reviewPages:pages.filter((p,i)=>p.failed || entries[i].candidates.length).map(p=>p.page),
    failedPages:pages.filter(p=>p.failed).map(p=>p.page),productRegions:count("product"),
    products:products.length,variants:count("variant"),duplicates:count("duplicate_reference")+count("product")+count("variant")-products.length,
    decorative:count("decorative_content"),uncertain:count("uncertain"),technical:count("technical_information"),
    missingNames:missing(["name"]),missingSkus:missing(["sku"]),missingImages:products.filter(p=>!p.image).length,
    missingAttributes:missing(["dimensions","finish","colour","material","specifications","sizeOptions","weight"]),
    rejectedFields:candidates.reduce((n,c)=>n+c.original.failedFields.length,0),pages};
}

export async function extractVision(input,work,hints,persist,progress,{
  runtime=ollama(),checkpoints={},deadline=Infinity,savePage,onIssue,thresholds=defaultThresholds,
}={}) {
  const {stdout}=await promisify(execFile)("pdfinfo",[input],{timeout:60000});
  const pages=Number(stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
  if (!pages || pages>300) throw new Error("Use an unlocked PDF with 1–300 pages.");
  const model=await runtime.check();
  const entries=[],previews={},issues=[];
  let total=0;
  for(let page=1;page<=pages;page++) {
    if (Date.now()>=deadline) throw new Error("Processing time limit reached. Retry to continue from saved pages.");
    let entry=checkpoints[page];
    if (!entry?.analysis) {
      const dir=await mkdtemp(join(work,"page-"));
      const start=Date.now();
      let step="render",preview=null,data;
      try {
        data=await prepare(input,dir,page,runtime.config);
        step="preview";
        preview=await persist("source","page-"+page+".jpg",await sharp(data.path).jpeg({quality:87}).toBuffer(),"image/jpeg");
        step="vision";
        const answer=await runtime.analyse(data.image,data.support);
        step="records";
        const records=await buildRecords(data,answer,preview,persist,thresholds,hints);
        entry={preview,candidates:records.candidates,analysis:{page,regions:records.regions,layout:answer.result.layout,
          inputs:{imageCount:data.images.length,lineCount:data.lines.length,ocrCharacters:data.ocr.length},
          compact:runtime.config.compact, textHintClipped:runtime.config.compact && data.support.length>380,
          timing:answer.timing,warnings:data.warnings,grid:answer.result.grid}};
      } catch(error) {
        if (error.code==="ENOENT") throw error;
        // Every failed page has a visible placeholder, never a successful empty page.
        const failed={page,lines:data?.lines??[],images:[],cells:[],warnings:[],text:""};
        const records=await buildRecords(failed,{result:{layout:"other",grid:"none",regions:[]}},preview,persist,thresholds,hints);
        const reason=String(error?.cause?.message ?? error?.message ?? "Unknown error").slice(0,240);
        records.candidates[0].original.warnings=["Page analysis failed ("+step+"): "+reason];
        entry={preview,candidates:records.candidates,analysis:{page,failed:true,regions:records.regions,warnings:[step],failure:String(error?.cause?.message ?? error?.message ?? "Unknown error").slice(0,240)}};
      } finally { await rm(dir,{recursive:true,force:true}); }
      entry.analysis.elapsedMs=Date.now()-start;
      entry.analysis.workerRSS=process.memoryUsage().rss;
      const percent=Math.min(99,Math.floor(100*page/pages));
      if (savePage && !entry.analysis.failed && !entry.analysis.warnings.length) await savePage(page,entry,percent);
      else await progress(percent);
    }
    for(const step of entry.analysis.warnings) {
      const issue={page,step,reason:entry.analysis.failure ?? null}; issues.push(issue); onIssue?.(issue);
    }
    total+=entry.candidates.length;
    if(total>2000) throw new Error("Split this catalogue into smaller PDFs before processing.");
    entries.push(entry);
    if(entry.preview) previews[page]=entry.preview;
  }
  const candidates=reconcile(entries.flatMap(e=>e.candidates));
  const report={...summarize(entries,candidates),model};
  return {pages,candidates,previews,issues,report,engine:"vision"};
}
