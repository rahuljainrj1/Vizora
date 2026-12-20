import fs from 'node:fs'
import {createClient} from '@supabase/supabase-js'
const dir='/private/tmp/vizora-migration.KF1qWF/', file=dir+'fixture.json'
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
function ok({data,error}){if(error)throw Error(error.message);return data}
const u=JSON.parse(fs.readFileSync(file))
import assert from 'node:assert/strict'
assert(fs.existsSync('tmp/client-benchmark/approval-results.json'))
assert(/^vizora-browser-[a-f0-9-]+@vizora\.test$/.test(u.email))
assert.equal(ok(await db.auth.admin.getUserById(u.id)).user.email,u.email)
const tenant=()=>db.from('vendors').select('id').eq('owner_user_id',u.id).eq('id',u.vendor).eq('business_name','Vizora browser QA')
assert.equal(ok(await tenant().single()).id,u.vendor)
const docs=ok(await db.from('catalog_documents').select('name,id,file_path,page_previews').eq('vendor_id',u.vendor))
assert.deepEqual(docs.map(d=>d.name).sort(),fs.readdirSync('samples').filter(s=>s.endsWith('.pdf')).sort())
const candidates=ok(await db.from('catalogue_candidates').select('original').eq('vendor_id',u.vendor))
assert.equal(candidates.length,421)
const images=candidates.flatMap(c=>c.original.imageOptions.map(o=>o.image))
const sources=docs.flatMap(d=>[d.file_path,...Object.values(d.page_previews)])
for(const [bucket,paths] of [['product-images',images],['catalogue-sources',sources]]){
 assert(paths.every(p=>docs.some(d=>p.startsWith(u.vendor+'/'+d.id+'/'))&&!p.includes('..')))
 const b=db.storage.from(bucket)
 for(let i=0;i<paths.length;i+=100)ok(await b.remove(paths.slice(i,i+100)))
 assert.equal(ok(await b.list(u.vendor)).length,0)
 console.log('cleared fixture objects',bucket,paths.length)
}
ok(await db.from('vendors').delete().eq('id',u.vendor).eq('owner_user_id',u.id).select('id').single())
assert.equal(ok(await tenant()).length,0)
ok(await db.auth.admin.deleteUser(u.id))
console.log('removed QA tenant and login')
fs.unlinkSync(file)
