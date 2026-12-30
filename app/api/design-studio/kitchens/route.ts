import { z } from "zod";
import { designSchema } from "@/components/design-studio/designs";
import { requireWorkspaceMember, hasTrustedOrigin } from "@/lib/supabase/auth";
import { ok, fail, parseRouteError } from "@/lib/api";

const key=z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const headers={"Cache-Control":"private, no-store"};
async function store(){
  const {client,vendor}=await requireWorkspaceMember();
  const bucket="catalog-assets";
  const {data}=await client.storage.getBucket(bucket);
  if(!data||data.public!==false)throw new Error("Private workspace storage unavailable.");
  return {files:client.storage.from(bucket),folder:vendor.id+"/kitchen-designs",workspace:vendor.id};
}

export async function POST(request:Request){
  if(!hasTrustedOrigin(request))return fail("Invalid origin",403);
  try{
    const {files,folder,workspace}=await store();
    const input=await request.json();
    if(input.workspace!==workspace)return fail("Workspace changed. Reload the editor.",409);
    const design=designSchema.parse(input.design);
    const id=key.parse(design.id);
    const json=JSON.stringify(design);
    if(json.length>500000)return fail("Design too large",413);
    const {error}=await files.upload(folder+"/"+id+".json",Buffer.from(json),{upsert:true,contentType:"application/json",cacheControl:"0"});
    if(error)return fail("Workspace storage unavailable.",503);
    return ok({id});
  }catch(e){return parseRouteError(e);}
}

export async function GET(request:Request){
  try{
    const {files,folder,workspace}=await store();
    const params=new URL(request.url).searchParams;
    if(params.get("workspace")!==workspace)return fail("Workspace changed.",409);
    const id=params.get("id");
    const download=async(name:string)=>{
      const {data}=await files.download(folder+"/"+name);
      if(!data)return [];
      const parsed=designSchema.safeParse(JSON.parse(await data.text()));
      return parsed.success&&parsed.data.id+".json"===name?[parsed.data]:[];
    };
    if(id)return ok(await download(key.parse(id)+".json"),{headers});
    const offset=z.coerce.number().int().nonnegative().parse(params.get("offset")??0);
    const {data,error}=await files.list(folder,{limit:10,offset,sortBy:{column:"updated_at",order:"desc"}});
    if(error)return fail("Workspace storage unavailable.",503);
    const designs=(await Promise.all(data.map(item=>download(item.name)))).flat();
    return ok({designs,next:data.length===10?offset+10:null},{headers});
  }catch(e){return parseRouteError(e);}
}
