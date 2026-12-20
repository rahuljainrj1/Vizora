import fs from 'node:fs'
import {createClient} from '@supabase/supabase-js'
const dir='/private/tmp/vizora-migration.KF1qWF/', file=dir+'fixture.json'
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
function ok({data,error}){if(error)throw Error(error.message);return data}
const u=JSON.parse(fs.readFileSync(file))
const rows=ok(await db.from('catalogue_candidates').select('source_page,original,fields,status,image_path').eq('vendor_id',u.vendor))
console.log(rows.filter(r=>!r.image_path||r.status!=='active').map(r=>[r.source_page,r.fields.name,r.original.sources[0].method,r.original.warnings]))
