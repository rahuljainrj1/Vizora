// Keep all pages tenant scoped. Never promote a pending candidate on SKU alone.
async function pages(query) {
  const records = [];
  for (let offset=0;;offset+=250) {
    const {data,error}=await query().order("id").range(offset,offset+249);
    if(error) throw new Error(error.message);
    records.push(...data);
    if(data.length<250) return records;
  }
}
const names = ["core-railing-catalogue.pdf","aluminium-railing.pdf"];
export async function approvedRailings(client,vendorId) {
  const docs=await pages(()=>client.from("catalog_documents").select("id,name")
    .eq("vendor_id",vendorId).in("name",names));
  const products=[];
  const pending=new Set();
  for(const doc of docs){
    const candidates=await pages(()=>client.from("catalogue_candidates")
      .select("id,status,product_id,sku:fields->>sku").eq("vendor_id",vendorId).eq("document_id",doc.id));
    const published=new Set(candidates.filter(c=>c.status==="active").map(c=>c.product_id));
    for(const c of candidates) if(c.status==="pending_review" && c.sku) pending.add(c.sku);
    if(!published.size) continue;
    const rows=await pages(()=>client.from("products")
      .select("id,sku,name,page:catalogue_attributes->importEvidence->0->>page,parent:catalogue_attributes->>parentSku,price:catalogue_attributes->>price,unit:catalogue_attributes->>pricingUnit,currency:catalogue_attributes->>currency")
      .eq("status","active").eq("source_document_id",doc.id).eq("vendor_id",vendorId));
    for(const row of rows.filter(row=>published.has(row.id))){
      products.push({...row,documentId:doc.id,supplier:doc.name===names[0]?"CORE":"TRUE LINE"});
    }
  }
  // Show detached active records separately and only on an exact code match.
  const codes=Array.from(pending).filter(s=>/^BRCV [0-9]+$/.test(s));
  const detached = codes.length ? await pages(()=>client.from("products").select("id,sku,name")
    .eq("vendor_id",vendorId).eq("status","active").is("source_document_id",null)
    .in("sku",codes)) : [];
  return {products:[...resolveHandrails(products),...detached.map(row=>({...row,supplier:"Standalone",documentId:null,parent:null}))]
    .sort((a,b)=>(a.sku||a.name).localeCompare(b.sku||b.name, "en", {numeric:true})),pending:pending.size};
}

// CORE, printed handrail tables. Only match an accessory to a unique
// section on the same page. Never guess joins for free-standing hardware.
export function resolveHandrails(rows) {
  const mains = /^(CHR-\d+)(?: Round| Half Round| Oval| Incline| Single LED| Dual LED)?$|^(CSHR-\d+) (?:50mm \(Round\)|\(\d+x\d+\))$/i;
  const spare = /^(CHR-\d+) (?:90° Bend|180° Jointer|WC|End Cap)$|^(CSHR-\d+) ?(?:WC|EC|\((?:90|180)º\))$/i;
  return rows.map(row=>{
    const match=spare.exec(row.sku);
    if(!match || row.parent || !row.page || !row.documentId || row.supplier!=="CORE")return row;
    const parents=rows.filter(p=>{
      const code=mains.exec(p.sku);
      return code && p.page===row.page && p.documentId===row.documentId && (code[1]||code[2])===(match[1]||match[2]);
    });
    return parents.length===1 ? {...row,parent:parents[0].sku} : row;
  });
}
