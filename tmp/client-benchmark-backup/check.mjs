import fs from 'node:fs'
import {createClient} from '@supabase/supabase-js'
const dir='/private/tmp/vizora-migration.KF1qWF/', file=dir+'fixture.json'
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
function ok({data,error}){if(error)throw Error(error.message);return data}
const u=JSON.parse(fs.readFileSync(file))
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const rows=async(t,s)=>ok(await db.from(t).select(s).eq('vendor_id',u.vendor))
const [docs,jobs,cands,prods,imgs,staged]=await Promise.all([
rows('catalog_documents','id,name,file_path,page_count,page_previews'),
rows('ingestion_jobs','document_id,status,extraction_report'),
rows('catalogue_candidates','document_id,status,product_id,image_path,fields,extraction_ready'),
rows('products','id,source_document_id,name,sku,catalogue_attributes'),
rows('product_images','product_id,storage_path,is_primary'),
rows('catalogue_browser_pages','document_id,page')])
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const summary=[]
for(const d of docs){
 const job=jobs.find(j=>j.document_id===d.id)
 if(!job){console.log(d.name,'staged',staged.filter(s=>s.document_id===d.id).length);continue}
 const report=job.extraction_report
 const cs=cands.filter(c=>c.document_id===d.id),active=cs.filter(c=>c.status==='active'),ps=prods.filter(p=>p.source_document_id===d.id)
 const images=imgs.filter(i=>ps.some(p=>p.id===i.product_id))
 const info={name:d.name,status:job.status,pages:report.pagesAnalysed,failed:report.failedPages,detected:cs.length,approved:active.length,pending:cs.filter(c=>c.status==='pending_review').length,ready:report.ready,products:ps.length,primary:images.filter(i=>i.is_primary).length,images:images.length,previews:Object.keys(d.page_previews).length,options:ps.filter(p=>p.catalogue_attributes.pricedOptions?.length).length,parents:ps.filter(p=>p.catalogue_attributes.parentSku).length}
 console.log(JSON.stringify(info))
 assert.equal(info.pages,d.page_count)
 assert.equal(info.products,info.approved)
 assert.equal(info.detected,report.products)
 assert.equal(info.approved,new Set(active.map(c=>c.product_id)).size)
 for(const c of active){
 const p=ps.find(p=>p.id===c.product_id)
 assert.equal(p.name,c.fields.name)
 assert.equal(p.sku,c.fields.sku||null)
 if(c.image_path)assert(images.some(i=>i.product_id===p.id&&i.is_primary&&i.storage_path===c.image_path))
 if(c.fields.price)assert.deepEqual(p.catalogue_attributes.price,c.fields.price)
 }
 if(process.argv.includes('verify')||process.argv.includes('partial')){
 assert.equal(report.ready,0)
 const download=async(bucket,path)=>Buffer.from(await ok(await db.storage.from(bucket).download(path)).arrayBuffer())
 assert.equal(sha(await download('catalogue-sources',d.file_path)),sha(fs.readFileSync('samples/'+d.name)))
 const files=[...images.map(i=>['product-images',i.storage_path]),...Object.values(d.page_previews).map(p=>['catalogue-sources',p])]
 while(files.length)await Promise.all(files.splice(0,6).map(async ([bucket,path])=>{
 const cached=dir+path.slice(-68)
 if(fs.existsSync(cached))return
 const data=await download(bucket,path)
 assert.equal(data.readUInt16BE(0),0xffd8)
 assert(path.endsWith(sha(data)+'.jpg'))
 fs.writeFileSync(cached,'verified')
 }))
 console.log('hashes verified',d.name)
 }
 summary.push(info)
}
if(process.argv.includes('verify')){
 assert.equal(staged.length,0);assert.equal(summary.length,5);assert.equal(jobs.length,5)
 assert.equal(new Set(docs.map(d=>d.name)).size,5)
 const skus=prods.map(p=>p.sku?.toLowerCase()).filter(Boolean)
 assert.equal(new Set(skus).size,skus.length)
 fs.writeFileSync('tmp/client-benchmark/approval-results.json',JSON.stringify(summary,null,2))
 console.log('verified',prods.length,imgs.length)
}
