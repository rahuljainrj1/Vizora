import { mkdtemp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { ollama, validatePage } from "../lib/catalogue/vision/runtime.mjs";
import { prepare } from "../lib/catalogue/vision/page.mjs";

const runtime = ollama();
const cache = resolve(process.env.CATALOGUE_BENCH_DIR || "docs/import-audit/runs/vision");
await mkdir(cache,{recursive:true,mode:0o700});
const paths = ["samples/02_tile-catalogue_grid.pdf","samples/05_decor-swatch-sheet.pdf","tmp/pdfs/vizora-catalog-sample.pdf","samples/kitchenbook-2.pdf"];
if (process.argv.includes("--capture")) {
  console.log(await runtime.check());
  for (const [index,file] of paths.entries()) {
    const input = resolve(file);
    const count = Number(execFileSync("pdfinfo",[input],{encoding:"utf8"}).match(/^Pages:\s+(\d+)/m)[1]);
    for(let page=1;page<=count;page++) {
      const work = await mkdtemp(join(tmpdir(),"viz-vision-"));
      try {
        const start = Date.now();
        const data = await prepare(input,work,page,runtime.config);
        const path = join(cache,index+"-"+page+".json");
        const key = fingerprint(data.image,data.support);
        const cached = await readFile(path,"utf8").then(JSON.parse).catch(()=>null);
        if (cached?.key===key) { validatePage(cached.result); continue; }
        const answer = await runtime.analyse(data.image,data.support);
        const elapsed = Date.now()-start;
        await writeFile(path,JSON.stringify({key,...answer,elapsed}));
        console.log(index,page,elapsed,data.cells.length,answer.result.layout,answer.result.grid,answer.result.regions.length);
      } catch(error) {
        console.error(index,page,error.message,error.cause?.message?.slice(0,120));
        process.exitCode=1;
      } finally { await rm(work,{recursive:true,force:true}); }
    }
  }
}

function fingerprint(image,support) {
  return createHash("sha256").update(JSON.stringify(runtime.config)).update(image).update(support).digest("hex");
}

import { truth } from "../tests/fixtures/catalogue-truth.mjs";
import { extractVision } from "../lib/catalogue/vision/engine.mjs";
import { iou } from "../lib/catalogue/vision/media.mjs";
const norm = s=>s?.toLowerCase().replace(/\s+/g," ").trim();
export function evaluate(expected,candidates) {
  const rows=candidates.filter(c=>["product","variant"].includes(c.original.classification));
  const used=new Set();
  const stats={expected:expected.length,predicted:rows.length,matched:0,sku:[0,0],attributes:[0,0],variants:[0,0],photos:[0,0],trace:[0,rows.length],
    duplicates:0,uncertain:candidates.filter(c=>c.original.classification==="uncertain").length,
    rejectedFields:candidates.reduce((n,c)=>n+c.original.failedFields.length,0),unaccounted:[],missed:[]};
  function record(key,ok) {stats[key][0]+=Number(Boolean(ok));stats[key][1]++;}
  for(const item of expected) {
    const matches=candidates.filter(c=>c.page===item.page && norm(c.fields.name)===norm(item.name));
    const pick=rows.filter(c=>!used.has(c) && matches.includes(c)).sort((a,b)=>rank(b)-rank(a))[0];
    function rank(c) {
      return Number(!!item.sku && norm(c.fields.sku)===norm(item.sku))+
        (item.photo && c.asset.crop ? iou(item.photo,c.asset.crop) : 0);
    }
    if (pick) { used.add(pick); stats.matched++; }
    else {
      const label=item.page+" "+item.name+" "+(item.sku??"");
      stats.missed.push(label);
      if(!matches.some(c=>!used.has(c) && (!item.photo || iou(c.original.box,item.photo)>.4)))
        stats.unaccounted.push(label);
    }
    if(item.sku) record("sku",pick && norm(pick.fields.sku)===norm(item.sku));
    for(const [k,v] of Object.entries(item.attributes??{})) record("attributes",pick && norm(pick.fields[k])===norm(v));
    for(const label of item.variants??[]) record("variants",norm(pick?.fields.variants)?.includes(norm(label)));
    if(item.option) record("variants",pick?.original.classification==="variant");
    if(item.photo) record("photos",pick?.image && pick.asset.crop && iou(item.photo,pick.asset.crop)>=.7);
  }
  const seen=new Set();
  for(const c of rows) {
    if(c.preview && c.original.sources.some(s=>s.page===c.page && s.evidence && s.box?.length===4)) stats.trace[0]++;
    const id=JSON.stringify([c.page,c.original.box,c.fields.name,c.fields.sku]);
    if(seen.has(id)) stats.duplicates++;
    seen.add(id);
  }
  return {...stats,precision:[stats.matched,rows.length],recall:[stats.matched,expected.length],
    falseDiscovery:[rows.length-stats.matched,rows.length],duplicateRate:[stats.duplicates,rows.length]};
}

if(process.argv.includes("--score")) {
  for(const [i,file] of paths.entries()) {
    if(process.env.ONLY && !process.env.ONLY.split(",").includes(String(i))) continue;
    const input=resolve(file);
    const work=await mkdtemp(join(tmpdir(),"viz-score-"));
    const out=join(cache,"review-"+i);
    await mkdir(out,{recursive:true});
    const start=Date.now();
    let capturedMs=0;
    const missing=[];
    try {
      const replay={config:runtime.config,check:async()=>({model:runtime.config.model}),async analyse(image,support) {
        const entry=await readFile(join(cache,i+"-"+this.page+".json"),"utf8").then(JSON.parse);
        if(entry.key!==fingerprint(image,support)) throw new Error("Source changed");
        capturedMs+=entry.elapsed;
        return {...entry,result:validatePage(entry.result)};
      }};
      const result=await extractVision(input,work,{},async (kind,name,bytes)=>{
        if (kind==="source") replay.page=Number(name.match(/\d+/)[0]);
        await writeFile(join(out,name),bytes);
        return name;
      },()=>{},{runtime:replay,onIssue:x=>missing.push(x)});
      const stats={file,...evaluate(truth[i],result.candidates),capturedMs,replayMs:Date.now()-start,issues:missing,
        failed:result.report.failedPages};
      console.log(JSON.stringify(stats));
      await writeFile(join(out,"report.json"),JSON.stringify({stats,...result},null,2));
      if(stats.failed.length) process.exitCode=1;
    } finally {await rm(work,{recursive:true,force:true});}
  }
}
