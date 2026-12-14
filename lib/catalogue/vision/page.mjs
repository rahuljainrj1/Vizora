import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import sharp from "sharp";
import { extractGeometry } from "../layout/geometry.mjs";
import { extractPage } from "../model.mjs";

const run = promisify(execFile);
const bounded = n => Math.min(1000,Math.max(0,Math.round(n)));
export const inside = ([x,y,r,b],[a,c,d,e]) => (x+r)/2>=a && (x+r)/2<=d && (y+b)/2>=c && (y+b)/2<=e;
export const union = boxes => [0,1,2,3].map(i => (i<2 ? Math.min : Math.max)(...boxes.map(b=>b[i])));

// Repeated aligned captions propose cells. The model must judge whether they
// describe products, options or unrelated content before images are eligible.
export function propose(lines, images) {
  const proposals = [];
  for (const {box} of images) {
    const [x,y,r,b] = box;
    if (r-x < 35 || b-y < 35 || r-x > 470 || b-y > 500) continue;
    const peers = images.filter(({box:[a,c,d,e]}) => Math.abs(d-a-r+x)<8 && Math.abs(e-c-b+y)<8);
    if (peers.length < 3) continue;
    const bottom = Math.min(b+100,...peers.filter(p=>Math.abs(p.box[0]-x)<10 && p.box[1]>=b-3).map(p=>p.box[1]));
    const right = Math.min(r+95,...peers.filter(p=>Math.abs(p.box[1]-y)<10 && p.box[0]>=r-3).map(p=>p.box[0]));
    const aligned = lines.filter(l=>Math.abs(l.box[0]-x)<12 && l.box[1]>=b-3 && l.box[3]<=bottom);
    const overlay = lines.filter(l=>inside(l.box,box) && l.box[1]>y+(b-y)*0.44);
    const side = lines.filter(l=>inside(l.box,[r,y,right,b]));
    const labels = (overlay.length ? overlay : aligned.length ? aligned : side).sort((a,b)=>a.box[1]-b.box[1]);
    if (!labels.length || labels.length>10 || labels.some(l=>l.text.length>90)) continue;
    const text = labels.map(l=>l.text);
    const [first,second] = text;
    const decor = /^(\d{3,})\s+([A-Z]{1,5})$/.exec(first);
    let fields;
    if (decor && second) fields = {sku:decor[1],finish:decor[2],name:second};
    else if (labels === side && second && /^[A-Z][A-Z, -]{1,24}$/.test(first)) {
      fields = {sku:first,name:second,finish:text.find(t=>/finish/i.test(t))};
    } else if (labels === overlay) {
      const match = /^(.+?)\s*\((\d+)\)$/.exec(text.join(" "));
      fields = match ? {name:match[1],sku:match[2]} : {name:text.join(" ")};
    } else {
      const record = ["Product: "+first,...text.slice(1).map(t=>t.replace(/^Code:/i,"SKU:").replace(/^Size:/i,"Dimensions:").replace(/^MRP:?\s+/i,"Price: "))];
      fields = extractPage(record.join("\n"))[0]?.fields;
    }
    if (fields?.name) proposals.push({ box:union([box,...labels.map(l=>l.box)]), photos:[box], fields,
      evidence:text.join("\n"), labels, embedded:box });
  }
  return proposals.length>=3 ? proposals : [];
}

export async function prepare(input, work, page, config) {
  const range = ["-f",String(page),"-l",String(page)];
  const exec = async (bin,args) => (await run(bin,args,{timeout:60000,maxBuffer:12000000})).stdout;
  const prefix = join(work,"page");
  const list = await exec("pdfimages",[...range,"-list",input]);
  const areas = list.trim().split("\n").slice(2).map(line=>line.trim().split(/\s+/)).map(row=>+row[3]*+row[4]);
  if (areas.some(n=>n>32000000) || areas.reduce((a,b)=>a+b,0)>64000000 || areas.length>500) throw new Error("Image budget exceeded");
  await exec("pdftoppm",[...range,"-scale-to",String(config.render),"-singlefile","-png",input,prefix]);
  const path = prefix+".png";
  const text = await exec("pdftotext",[...range,"-layout",input,"-"]);
  const g = await extractGeometry(input,work,page);
  const {width,height} = g.pageSize;
  const normalize = b=>b.map((v,i)=>bounded(1000*v/(i%2 ? height : width)));
  const lines = g.lines.filter(l=>l.text).map(l=>({text:l.text,box:normalize(l.bbox),source:"pdf"}));
  const images = [];
  for (const {src,bbox} of g.images) {
    if (!src?.startsWith(join(work,"layout-"+page+"-")) || !/\.(png|jpe?g)$/i.test(src)) continue;
    const box = normalize(bbox);
    const same = images.find(i=>i.box.join()===box.join());
    if (same) { same.composite=true; continue; }
    const meta = await sharp(src).metadata().catch(()=>null);
    if (meta) images.push({src,box,width:meta.width,height:meta.height});
  }
  let ocr = "";
  const warnings = [];
  if (text.replace(/\s/g,"").length<30 || images.some(({box:[x,y,r,b]})=>(r-x)*(b-y)>500000)) {
    try {
      const {stdout} = await run("tesseract",[path,"stdout","-l",config.language,"--psm","11","tsv"],
        {timeout:45000,maxBuffer:4000000,env:{...process.env,OMP_THREAD_LIMIT:"1"}});
      const raster = await sharp(path).metadata();
      for (const row of stdout.split("\n")) {
        const parts = row.split("\t");
        if (parts[0]!=="5" || !parts[11]?.trim()) continue;
        const [x,y,w,h,score] = parts.slice(6,11).map(Number);
        const box = [x,y,x+w,y+h].map((v,i)=>bounded(v*1000/(i%2?raster.height:raster.width)));
        lines.push({text:parts[11],box,source:"ocr",score:score/100});
        ocr += parts[11]+" ";
      }
    } catch { warnings.push("ocr"); }
  }
  const cells = propose(lines.filter(l=>l.source==="pdf"),images);
  const context = JSON.stringify({gridProposals:cells.map(c=>[c.box,c.evidence]),text,ocr});
  const limit = Math.floor(config.context*1.25);
  if (context.length>limit) warnings.push("context");
  const image = await sharp(path).resize({width:config.inference,height:config.inference,fit:"inside"}).jpeg({quality:92}).toBuffer();
  return {page,path,text,ocr,lines,images,cells,warnings,image,support:context.slice(0,limit)};
}
