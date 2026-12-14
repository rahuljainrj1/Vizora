import { fieldsSchema, extractPage } from "../model.mjs";
import { confidenceBand, technicalSheet } from "../identification.mjs";
import { inside, union } from "./page.mjs";
import { area, overlap, iou, generateMedia } from "./media.mjs";

const full = [0,0,1000,1000];
const clean = s => s.toLowerCase().replace(/\s+/g," ").trim();
const actionable = kind => ["product","variant"].includes(kind);
const pairs = fields => Object.fromEntries(fields.map(({key,value})=>[key,value]));
const usable = s => s && !/^(?:unknown|none|n\/?a|null|not available|-+)$/i.test(s.trim());

export function detect(data, result) {
  const confirmed = ["product","variant"].includes(result.grid) && !data.warnings.includes("context");
  const proposals = data.cells.map(c=>({...c,kind:confirmed?result.grid:"uncertain",confidence:null,
    reason:confirmed?"Visual grid and aligned caption":"Grid association unconfirmed"}));
  const regions = result.regions.map(r=>{
    const fields=pairs(r.fields);
    const heading = fields.name && data.cells.length && data.lines.some(l=>clean(l.text)===clean(fields.name) &&
      l.box[3]<Math.min(...data.cells.map(cell=>cell.box[1])));
    // Preserve a contradictory whole-page prediction as evidence, never
    // let a printed grid masthead become an additional product.
    return {...r, fields:heading?{}:fields,kind:heading?"uncertain":r.kind,model:r,
      reason:heading?"Page heading overlaps a product grid":"Visual region"};
  });
  const labelled = extractPage(data.text);
  const sheet = technicalSheet(data.text);
  if (sheet) labelled.push(sheet);
  for (const item of labelled) {
    if (!item.fields.sku && !sheet && !item.brochure && !item.fields.dimensions) continue;
    const {name,sku} = item.fields;
    const match = [...proposals,...regions].find(r=>(sku && r.fields.sku===sku) || (name && r.fields.name===name && (!sku || !r.fields.sku)));
    const labels = data.lines.filter(l=>[name,sku].some(v=>v && clean(l.text).includes(clean(v))));
    if (match) {
      if (!match.embedded) {
        match.fields = {...item.fields,...match.fields};
        if (name && sku && labelled.length===1 && match.kind==="product" && !match.photos.length) match.box=full;
        if (labels.length) match.box=union([match.box,...labels.map(l=>l.box)]);
      }
      continue;
    }
    const box = labelled.length===1 ? full : labels.length ? union(labels.map(l=>l.box)) : full;
    regions.push({box,photos:[],kind:"uncertain",fields:item.fields,confidence:null,reason:"Text entry not confirmed by vision"});
  }
  for (const region of regions) {
    const {name,sku} = region.fields;
    if (!name || sku || area(region.box)<950000 || region.photos.length || !actionable(region.kind)) continue;
    const caption=data.lines.find(l=>clean(l.text).startsWith(clean(name)+" | "));
    if (caption) {
      const description=caption.text.split("|").slice(1).join("|").trim();
      region.fields.description ??= description;
      region.box=caption.box;
    } else if (!region.fields.model && !region.fields.dimensions && !region.fields.productType) {
      region.kind="uncertain";
      region.reason="Page title without corroborating product evidence";
    }
  }
  const all = [...proposals,...regions];
  // Keep uncovered image placements and identifier lines visible, including
  // places where the model returned no detections.
  const gaps = [...data.images,...data.lines.filter(l=>/^(sku|item code|code|product|model)\s*:/i.test(l.text))];
  for (const {box} of gaps) {
    if (area(box)<500 && !data.lines.some(l=>l.box===box)) continue;
    if (all.some(r=>overlap(r.box,box)>=area(box)*.65)) continue;
    all.push({box,photos:[],fields:{},kind:"uncertain",reason:"Unaccounted source region"});
  }
  if (!all.length || data.warnings.length || (data.cells.length===0 && result.grid!=="none" && !regions.some(r=>r.fields.sku))) all.push({box:full,photos:[],fields:{},kind:"uncertain",reason:"Check page coverage"});
  return all;
}

function verified(region, lines, thresholds) {
  const accepted={}, evidence={}, fieldScores={}, failedFields=[], states={};
  const local = region.labels ?? lines.filter(l=>inside(l.box,region.box));
  const text = local.map(l=>l.text).join(" ");
  for (const [key,value] of Object.entries(region.fields)) {
    if (!usable(value)) continue;
    const parsed = fieldsSchema.shape[key]?.safeParse(value);
    const verbatim = new RegExp("(?<![\\p{L}\\d])"+clean(value).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\p{L}\\d])","u");
    const hit = local.find(l=>verbatim.test(clean(l.text)));
    const symbol = {INR:"₹",GBP:"£",EUR:"€"}[value];
    const currency = key==="currency" && region.labels && symbol && text.includes(symbol);
    if (!parsed?.success || (!hit && !currency && !verbatim.test(clean(text)))) {
      states[key]=parsed?.success?"unassociated":"rejected";
      failedFields.push(key);
      continue;
    }
    const source = hit ?? local.find(l=>currency && l.text.includes(symbol));
    const support = source?.source==="ocr" ? Math.max(0,source.score) : source ? 1 : .65;
    const score = Math.min(support,region.confidence ?? (region.labels ? support : thresholds.medium));
    evidence[key]={text:source?.text ?? text,box:source?.box ?? region.box,source:source?.source ?? "region",score};
    if (score<thresholds.medium) { states[key]="unassociated"; failedFields.push(key); continue; }
    accepted[key]=parsed.data;
    fieldScores[key]=score;
    states[key]="supported";
  }
  const fields=fieldsSchema.parse(accepted);
  for (const key of Object.keys(fields)) {
    if (!states[key]) states[key]=local.some(l=>clean(l.text).startsWith(key.toLowerCase()+":"))?"missed":"unknown";
  }
  return {fields,fieldScores,failedFields,states,evidence,text};
}

export async function buildRecords(data, answer, preview, persist, thresholds, hints) {
  const {page}=data;
  const regions=detect(data,answer.result);
  const candidates=[];
  for (const [ordinal,r] of regions.entries()) {
    if (r.kind==="decorative_content" && !Object.keys(r.fields).length && r.confidence>=thresholds.high) continue;
    const {fields,fieldScores,failedFields,states,evidence,text} = verified(r,data.lines,thresholds);
    if (r.labels && r.labels.length>1 && !fields.sku && /^\d+$/.test(fields.name??"")) r.kind="uncertain";
    let kind = r.kind;
    if (kind==="decorative_content" || (actionable(kind) && (!fields.name || failedFields.includes("sku") ||
      (!fields.sku && (/^[\d.]+\s*(mm|cm|m)?$/i.test(fields.name) || fields.name.length>100))))) kind="uncertain";
    r.kind=kind;
    const media=[];
    const warnings=[];
    if (kind==="duplicate_reference" || kind==="technical_information") warnings.push("Verify the related product before merging or approving");
    if (kind==="uncertain") warnings.push(r.reason);
    if (failedFields.length) warnings.push("Unverified fields: "+failedFields.join(", "));
    for (const [i,box] of r.photos.entries()) {
      const support=overlap(box,r.box)/(area(box)||1);
      const competing=regions.some(other=>other!==r && other.photos.some(b=>iou(b,box)>.65));
      const identity = fieldScores.name ?? 0;
      const captionGap = r.labels ? Math.max(0,r.labels[0].box[1]-box[3]) : 0;
      const evidenceScore = r.labels ? (1 - captionGap / Math.max(1,box[3]-box[1])) : r.confidence;
      const score = Math.max(0,Math.min(identity,support,evidenceScore));
      if (!actionable(kind) || competing || score<thresholds.high || area(box)>900000 ||
        (!r.embedded && data.lines.some(l=>inside(l.box,box) && l.text.length>50))) {
        warnings.push("Image association withheld");
        continue;
      }
      try {
        const item=await generateMedia(data,box,"page-"+page+"-"+ordinal+"-"+i,persist,score,r.reason);
        if (item) media.push(item);
      } catch { data.warnings.push("image"); warnings.push("Image generation failed"); }
    }
    const primary=media[0], image=primary?.image ?? null;
    const scores={identification:actionable(kind)?fieldScores.name??0:0,name:fieldScores.name??0,sku:fieldScores.sku??0,
      category:fieldScores.category??0,image:primary?.score??0,attributes:Math.min(...Object.values(fieldScores),1)};
    const confidence=confidenceBand(Math.min(scores.identification,scores.image,scores.sku,scores.attributes),thresholds);
    const source={page,ordinal,method:"local-vision",box:r.box,evidence:text,fields:{...fields},image,
      model:r.model ?? {grid:answer.result.grid,layout:answer.result.layout},classification:kind};
    const asset=primary ? {origin:primary.source,sourcePage:page,crop:primary.box,originalAsset:primary.reference,
      thumbnail:primary.thumbnail,width:primary.width,height:primary.height,textureStatus:"unprepared",format:"jpeg",
      associationConfidence:confidenceBand(primary.score,thresholds),score:primary.score,evidence:primary.evidence,
      reviewStatus:"pending",additionalImages:media.slice(1).map(m=>({page,path:m.image}))} : {};
    candidates.push({page,ordinal,preview,image,asset,fields,original:{
      fields:{...fields},method:"local-vision",classification:kind,box:r.box,fieldScores,fieldEvidence:evidence,states,
      failedFields,warnings,thresholds,scores,confidence,reviewPriority:kind==="uncertain" || confidence==="low"?0:1,
      sources:[source],evidence:text,ocr:data.lines.filter(l=>l.source==="ocr"&&inside(l.box,r.box)).map(l=>l.text).join(" "),
      model:source.model,imageOptions:media,categoryHint:hints.category??null,hints,
    }});
  }
  return {candidates,regions:regions.map(r=>({kind:r.kind,box:r.box}))};
}
