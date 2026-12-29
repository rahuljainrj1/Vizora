import { railGroup } from "./railing.mjs";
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
export async function approvedRailings(client, vendorId, dedicated = false) {
  const [docs, candidates, rows, categories] = await Promise.all([
    pages(() => client.from("catalog_documents").select("id,name").eq("vendor_id",vendorId)),
    pages(() => client.from("catalogue_candidates")
      .select("id,document_id,status,product_id,sku:fields->>sku,name:fields->>name,subcategory:fields->>subcategory,productType:fields->>productType")
      .eq("vendor_id",vendorId).in("status",["active","pending_review"])),
    pages(() => client.from("products")
      .select("id,sku,name,brand,manufacturer,category_id,source_document_id,page:catalogue_attributes->importEvidence->0->>page,parent:catalogue_attributes->>parentSku,price:catalogue_attributes->>price,unit:catalogue_attributes->>pricingUnit,currency:catalogue_attributes->>currency,subcategory:catalogue_attributes->>subcategory,productType:catalogue_attributes->>productType")
      .eq("status","active").eq("vendor_id",vendorId)),
    pages(() => client.from("categories").select("id,name").eq("vendor_id",vendorId)),
  ]);
  const sources = new Map(docs.map(doc => [doc.id, doc.name]));
  const categoryNames = new Map(categories.map(c => [c.id,c.name]));
  const published = new Set(candidates.filter(c => c.status === "active" && c.product_id)
    .map(c => c.document_id + ":" + c.product_id));
  const pending = candidates.filter(c => c.status === "pending_review" &&
    railGroup({...c,catalogue_attributes:c}, dedicated)).length;
  const products = [];
  const eligible = rows.filter(row => row.sku && (!row.source_document_id ||
    (sources.has(row.source_document_id) && published.has(row.source_document_id + ":" + row.id))));
  const classified = eligible.filter(row => railGroup({
    ...row, category: categoryNames.get(row.category_id),
    catalogue_attributes: {...row, parentSku: row.parent},
  }, dedicated));
  const groups = new Set(classified.map(row => row.id));
  const parents = new Set(classified.filter(row => row.source_document_id)
    .map(row => row.source_document_id + ":" + row.sku));
  for (const row of eligible) {
    const documentId = row.source_document_id;
    const source = sources.get(documentId);
    if (!groups.has(row.id) && !(row.parent && parents.has(documentId + ":" + row.parent))) continue;
    const supplier = row.brand?.trim() || row.manufacturer?.trim() ||
      (source === "core-railing-catalogue.pdf" ? "CORE" : source === "aluminium-railing.pdf" ? "TRUE LINE" : source || "Standalone");
    products.push({id:row.id,sku:row.sku,name:row.name,page:row.page,parent:documentId ? row.parent : null,
      price:row.price,unit:row.unit,currency:row.currency,documentId,supplier});
  }
  return {products:resolveHandrails(products).sort((a,b)=>a.sku.localeCompare(b.sku,"en",{numeric:true})),pending};
}

// CORE, printed handrail tables. Only match an accessory to a unique
// section on the same page. Never guess joins for free-standing hardware.
export function resolveHandrails(rows) {
  const mains = /^(CHR-\d+)(?: Round| Half Round| Oval| Incline| Single LED| Dual LED)?$|^(CSHR-\d+) (?:50mm \(Round\)|\(\d+x\d+\))$/i;
  const spare = /^(CHR-\d+) (?:90° Bend|180° Jointer|WC|End Cap)$|^(CSHR-\d+) ?(?:WC|EC|\((?:90|180)º\))$/i;
  return rows.map(row=>{
    const match=spare.exec(row.sku);
    if(!match || row.parent || !row.page || !row.documentId || !/^CORE$/i.test(row.supplier))return row;
    const parents=rows.filter(p=>{
      const code=mains.exec(p.sku);
      return code && /^CORE$/i.test(p.supplier) && p.page===row.page && p.documentId===row.documentId && (code[1]||code[2])===(match[1]||match[2]);
    });
    return parents.length===1 ? {...row,parent:parents[0].sku} : row;
  });
}
