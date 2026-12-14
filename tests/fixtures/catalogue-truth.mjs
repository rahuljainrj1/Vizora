// Independent manual transcription. Image boxes are normalized page coordinates.
// A position identifies one pictured option, even when another has the same name.
const tileNames = ["Calacatta","Nero Marquina","Travertine","Cement Grey","Terrazzo Pearl","Slate Black","Statuario","Basalt Dust","Onyx Honey"];
const tileCodes = "612-CGP 612-CGM 612-NMP 88-NMM 88-TRP 88-TRM 66-CEP 66-CEM 66-TZP 612-TZM 612-SLP 612-SLM 88-STP 88-STM 88-BDP 66-BDM 66-OHP 66-OHM".split(" ");
const prices = [78,85,92,99,106,113,120,127,134,81,88,95,102,109,116,123,130,137];
const tiles = tileCodes.map((id,i)=>{
  const finish = i%2 ? "Matt":"Polished";
  const size = {612:"600x1200",88:"800x800",66:"600x600"}[id.split("-")[0]];
  const x = i%2 ? 529:76, y = [74,353,632][Math.floor(i%6/2)];
  return {page:Math.floor(i/6)+1,name:tileNames[Math.floor(i/2)]+" "+finish+" "+size,sku:"STL-"+id,
    attributes:{finish,dimensions:size.replace("x"," x ")+" mm",price:String(prices[i]),currency:"INR",pricingUnit:"sq ft"},
    photo:[x,y,x+252,y+178]};
});

const swatches = [
  "1012 SF Natural Oak","1014 SF Honey Oak","1020 MT Light Ash","1024 MT Walnut Brown","1027 MT Dark Walnut","1031 WG Ash Grey",
  "1035 WG Teak Classic","1040 WG Wenge","1044 SF Beech Natural","1048 SF Maple Cream","1052 MT Rosewood","1056 MT Smoked Oak",
  "2001 GL Arctic White","2002 MT Warm Ivory","2005 GL Carrara Marble","2008 MT Dove Grey","2011 MT Stone Grey","2014 MT Graphite",
  "2017 GL Jet Black","2020 MT Sage Green","2024 MT Olive","2028 MT Navy","2031 MT Terracotta","2035 MT Mustard",
  "3001 TX Charcoal Slate","3003 TX Sandstone","3006 TX Concrete Light","3009 TX Concrete Dark","3012 TX Basalt","3015 TX Travertine",
  "4001 LN Linen Natural","4003 LN Linen Grey","4005 LN Linen Sand","4008 LN Linen Charcoal","4010 LN Linen Sage","4012 LN Linen Blush"
].map((row,i)=>{
  const [sku,finish,...name]=row.split(" ");
  const x=[76,378,681][i%3],y=[84,292,500,708][Math.floor(i%12/3)];
  return {page:Math.floor(i/12)+1,name:name.join(" "),sku,attributes:{finish},photo:[x,y,x+218,y+167]};
});
const railing=[{page:3,name:"FLUTED STONE RAILING",sku:"RAIL-01",attributes:{material:"Stone veneer over metal frame",finish:"Warm oak, pearl white, sand grey"},
  variants:["Golden Oakwood","Pearl White"],photo:null}];

// Count each named configuration once, on its first spread. Layout index
// references on 41 repeat these, except the additional alder L1 configuration.
const kitchen=[
  [7,"black line","walnut, matt black glass, smoked glass"],[10,"filigno","oak white oil, phedra ceramic"],
  [13,"linee","oak, matt medium grey glass"],[16,"ark"],[17,"linee","walnut, matt pebble glass"],
  [19,"linee","oak, matt taupe glass"],[20,"l1","beech heartwood, bronze and matt dark brown glass"],
  [21,"k7","walnut, bronze glass"],[24,"loft","wild walnut, smoked glass"],[27,"loft","wild oak, satin-finish glass"],
  [28,"loft extension table"],[29,"rondo","beech heartwood, clear glass"],[41,"l1","alder, glossy white glass"]
].map(([page,name,variant])=>({page,name,variants:variant?[variant]:[],photo:null}));
const rect=(x,y,w,h)=>[x/860*1000,y/545*1000,(x+w)/860*1000,(y+h)/545*1000].map(Math.round);
function row(page,y,names,material,codes=[],w=59,h=45){
  names.split(";").forEach((name,i)=>kitchen.push({page,name,sku:codes[i],attributes:{material},option:true,photo:rect(468+i*w,y,w-1,h)}));
}
row(32,54,"alder;beech;beech heartwood;oak;wild oak;cherry","wood");
row(32,100,"walnut;wild walnut;maple white oil;oak white oil;wild oak white oil","wood");
row(32,179,"white (optiwhite);sand (optiwhite);pebble (optiwhite);bronze (matt only);taupe (optiwhite);sludge (optiwhite)","glass");
row(32,225,"brown;dark brown;medium grey (optiwhite);anthracite;black","glass");
row(32,304,"phedra;cement;iron moss;basalt black","ceramic");
row(32,383,"white;taupe;dark brown;anthracite;black","leather",["71018","72218","74024","70241","70240"]);
row(32,462,"983;144;188;248;384","Clara fabric");
const handles=[
  ["GPS","handle"],["GPE","handle"],["FG","flush strip handle"],["PG","pendulum handle"],
  ["GFU","grip joint"],["AP-SD, AP-TD","Servo Drive (electric) or touch mechanism (mechanical)"],
  ["GKU","cubic handle bar"],["MG","metal handle"],["GR","round handle bar"],["EF","round handle bar"],["GO","oval handle bar"]
];
handles.forEach(([sku,name],i)=>kitchen.push({page:33,sku,name,photo:rect(i%2?646:468,[54,119,216,315,379,443][Math.floor(i/2)],104,63)}));
row(34,54,"beech;maple white oil;oak;walnut","solid wood",[],89,76);
row(34,165,"phedra;cement;iron moss;basalt black","ceramic",[],89,76);
row(34,242,"white;sand;dark grey;black","ceramic",[],89,76);
row(34,353,"white;sand;amazon;dark grey","quartz",[],89,76);
row(34,430,"black","quartz",[],89,76);
export const truth=[tiles,swatches,railing,kitchen];
