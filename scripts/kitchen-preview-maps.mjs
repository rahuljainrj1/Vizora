import sharp from "sharp";
import {mkdir,readFile,writeFile} from "node:fs/promises";
const source=await readFile("lib/product-assets/materials.ts","utf8");
let before=0,after=0;
for(const call of source.matchAll(/demo\("[^\n]+?, "([\w-]+)", \[[\d.]+, [\d.]+\].+?\)/g)){
  const directory=call[1];
  const out="public/materials/preview/"+directory;
  await mkdir(out,{recursive:true});
  for(const name of ["albedo","normal","roughness",...(call[0].includes("ao: true")?["ao"]:[])]){
    const input=await readFile("public/materials/"+directory+"/"+name+".jpg");
    const size=name==="albedo"?768:512;
    const data=await sharp(input).resize(size,size,{fit:"inside",withoutEnlargement:true}).webp({quality:name==="normal"?90:82}).toBuffer();
    await writeFile(out+"/"+name+".webp",data);
    before+=input.length;
    after+=data.length;
  }
}
console.log({before,after});
