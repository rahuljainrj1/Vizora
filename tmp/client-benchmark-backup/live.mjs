import fs from 'node:fs'
import {createClient} from '@supabase/supabase-js'
import {chromium,expect} from '@playwright/test'
import {signIn} from '../../tests/browser-sign-in.ts'
const dir='/private/tmp/vizora-migration.KF1qWF/', file=dir+'fixture.json'
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
function ok({data,error}){if(error)throw Error(error.message);return data}
const business_name='Vizora browser QA'
if(!fs.existsSync(file)){
 const email='vizora-browser-'+crypto.randomUUID()+'@vizora.test',password=crypto.randomUUID()+'Az!2'
 const {user}=ok(await db.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{business_name}}))
 fs.writeFileSync(file,JSON.stringify({email,password,id:user.id}),{mode:0o600})
}
const u=JSON.parse(fs.readFileSync(file))
if(!u.vendor){
 u.vendor=(ok(await db.from('vendors').insert({owner_user_id:u.id,business_name}).select('id').single())).id
 fs.writeFileSync(file,JSON.stringify(u))
}
const ctx=await chromium.launchPersistentContext(dir+'profile',{channel:'chrome',headless:true,baseURL:'http://127.0.0.1:3368'})
const page=ctx.pages()[0]
try {
await page.goto('/catalogue');if(page.url().includes('/login'))await signIn(page,u.email,u.password,'/catalogue')
console.log('signed in')
async function run(name){
 const p=await ctx.newPage(),log=(...a)=>console.log(name,...a)
 p.setDefaultTimeout(30000)
 let n=0
 p.on('response',async r=>{
 const path=new URL(r.url()).pathname
 if(path.includes('/batches')&&r.ok()){if(++n%5===0)log('pages',n)}
 else if(path.includes('client-imports')||r.status()>=400)log(path.split('/').pop(),r.status(),!r.ok()&&path.startsWith('/api/')?(await r.text().catch(()=>'')).slice(0,250):'')
 })
 const btn=(name)=>p.getByRole('button',{name,exact:true}).first()
 const d=p.getByRole('dialog')
 try{
 await p.goto('/catalogue?tab=documents')
 await btn('Upload Catalogue').click()
 await d.getByLabel('Browse PDF files').setInputFiles('samples/'+name)
 await btn('Continue').click()
 await expect(d.getByLabel('This browser')).toBeChecked()
 await btn('Upload and process').click()
 await d.getByText(/^(Processed|Failed)$/).waitFor({timeout:1800000})
 log((await d.innerText()).slice(-360))
 await btn('View uploads').click({timeout:4000})
 const row=p.locator('article').filter({hasText:name})
 const approve=row.getByRole('button',{name:/Approve ready products/})
 await approve.waitFor()
 log(await approve.innerText())
 const saved=p.waitForResponse(r=>r.url().endsWith('/api/catalogue')&&r.request().method()==='POST',{timeout:120000})
 await approve.click()
 const r=await saved
 log('approval',r.status(),(await r.text()).slice(0,180))
 await approve.waitFor({state:'hidden'})
 }catch(e){log(e.message.slice(0,240),(await p.locator('body').innerText()).slice(-650));process.exitCode=1}
 finally{await p.close()}
}
await Promise.all(process.argv.slice(2).map(run))
}finally{await ctx.close()}
