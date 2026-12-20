const sharp=require("sharp"),base='tmp/pdfs/recheck/';
async function sheet(name,files,w,h,cols) {
 const tiles=await Promise.all(files.map(async(f,i)=>({input:await sharp(base+f+'.jpg').resize(w,h,{fit:'contain',background:'white'}).png().toBuffer(),left:i%cols*w,top:Math.floor(i/cols)*h})))
 await sharp({create:{width:cols*w,height:h*Math.ceil(files.length/cols),channels:3,background:'white'}}).composite(tiles).jpeg({quality:90}).toFile(base+name+'.jpg')
}
sheet('extras',['a-54','a-55','a-56','c-23','c-24','c-02'],340,440,3)
sheet('kit',[7,10,13,16,17,19,20,21,24,27,28,29,41,32,33,34].map(i=>'k-'+String(i).padStart(2,'0')),320,205,4)
sheet('other',Array.from({length:43},(_,i)=>i+1).filter(i=>![7,10,13,16,17,19,20,21,24,27,28,29,41,32,33,34].includes(i)).map(i=>'k-'+String(i).padStart(2,'0')),235,149,5)
