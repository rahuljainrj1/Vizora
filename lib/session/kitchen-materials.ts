import { catalogueOptions, sampleOption } from "../product-assets/catalogue-materials";
import type { CatalogueProduct } from "../catalogue/types";
import type { MaterialAsset } from "../product-assets/materials";
import { surfaceRefs, type KitchenPlan } from "../kitchen-plan";

type Field=keyof KitchenPlan["views"][number]["refs"];
export type KitchenMaps=Partial<Record<Field,MaterialAsset|null>>[];
export function kitchenMaps(plan:KitchenPlan,products:CatalogueProduct[]):KitchenMaps{
  return plan.views.map((_,i)=>{
    const result:KitchenMaps[number]={};
    const refs=surfaceRefs(plan,i);
    for(const field of Object.keys(refs) as Field[]){
      const ref=refs[field]!;
      const product=products.find(p=>p.id===ref.id);
      const matches=product?catalogueOptions(product,field).filter(({reference:r})=>
        r.variantId===ref.variant&&(!ref.materialId||ref.materialId===r.materialId)):[];
      const sample=product&&!matches.length?sampleOption(product,field,ref.variant,true,ref.materialId?{materialId:ref.materialId,productId:ref.id,variantId:ref.variant,crop:ref.crop}:undefined):undefined;
      const asset=matches.length===1?matches[0].material:sample&&(!ref.materialId||sample.asset.id===ref.materialId)?sample.material:null;
      result[field]=asset?{...asset,identity:{kind:"catalogue",productId:ref.id,variantId:ref.variant}}:null;
    }
    return result;
  });
}
