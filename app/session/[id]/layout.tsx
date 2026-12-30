
import { CustomerSessionShell } from "@/components/session/customer/customer-session-shell";
import { startCustomerSession, getCustomerSessionBundle } from "@/lib/session/customer-bundle";
import { ReadonlyCatalog } from "@/components/session/readonly-catalog";
import { Suspense, type ReactNode } from "react";
import { preload } from "react-dom";
import { finishFields,finishGroups } from "@/components/design-studio/designs";
import { previewMaterial, type MaterialAsset } from "@/lib/product-assets/materials";
import { surfaceRefs } from "@/lib/kitchen-plan";
import { KitchenStartup } from "@/components/session/kitchen-startup";
import OpeningSession from "../loading";

export const dynamic = "force-dynamic";

export default async function SessionLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Suspense fallback={<Suspense fallback={<OpeningSession/>}><EarlyKitchen id={id}/></Suspense>}>
    <SessionContent id={id}>{children}</SessionContent>
  </Suspense>;
}

async function EarlyKitchen({id}:{id:string}){
  const plan=await startCustomerSession(id).plan;
  if(!plan)return <OpeningSession/>;
  const refs=surfaceRefs(plan,0);
  const finishes:Array<{surface:string;name:string;image?:string}>=[];
  for(const field of finishFields){
    const ref=refs[field];
    if(ref?.name)finishes.push({surface:finishGroups[field].label,name:ref.name});
    if(refs[field])continue;
    const asset=(finishGroups[field].finishes as Record<string,MaterialAsset>)[plan.views[0][field]];
    if(asset)finishes.push({surface:finishGroups[field].label,name:asset.label+" (sample)",image:previewMaterial(asset).maps.albedo});
    if(asset)for(const url of Object.values(previewMaterial(asset).maps)){
      if(url?.startsWith("/materials/"))preload(url,{as:"image",crossOrigin:"anonymous"});
    }
  }
  return <KitchenStartup finishes={finishes.slice(0,3)} poster={plan.posters?.[0]}/>;
}

async function SessionContent({id,children}:{id:string;children:ReactNode}){
  const resolved = await getCustomerSessionBundle(id);
  const sessionTitle = resolved.kind === "collaborative"
    ? resolved.bundle.session.title
    : resolved.bundle.catalog.cover_title ?? resolved.bundle.catalog.title;
  const showroom = resolved.bundle.vendor.business_name;

  return (
    <CustomerSessionShell
      sessionId={id}
      sessionTitle={sessionTitle}
      showroom={showroom}
      bundle={resolved.kind === "collaborative" ? resolved.bundle : null}
    >
      {resolved.kind === "readonly" ? <ReadonlyCatalog bundle={resolved.bundle} /> : children}
    </CustomerSessionShell>
  );
}
