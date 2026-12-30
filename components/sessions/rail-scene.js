import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function showRail(canvas, models, settings, look) {
  const {system,mount}=settings;
  const height=Number(settings.heightMm ?? 1000)/1000;
  const frame=Number(settings.frameMm ?? 45)/1000;
  const thickness=Number(settings.glassMm ?? 14)/1000;
  const bay=Number(settings.bayMm ?? 1100)/1000;
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene = new T.Scene();
  scene.background = new T.Color(0xeeeae3);
  const camera = new T.OrthographicCamera(-1,1,1,-1,0.001,100);
  const controls = new OrbitControls(camera,canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.maxPolarAngle = Math.PI/2;
  controls.minPolarAngle = 0.12;
  const sun = new T.DirectionalLight(0xfff5df,2.6);
  sun.position.set(4,6,3);
  scene.add(sun,new T.HemisphereLight(0xf4fbff,0xd5bfa9,1.9));
  const metal = new T.MeshStandardMaterial({color:look.base ?? 0x494440,metalness:0.32,roughness:0.42});
  const hand=metal.clone();
  hand.color.set(look.hand ?? look.base ?? 0x494440);
  const glass = new T.MeshStandardMaterial({color:look.glass ?? 0x86bbbe,transparent:true,opacity:1-Number(settings.transparency ?? 52)/100,roughness:0.16,depthWrite:false});
  const edge = new T.MeshBasicMaterial({color:0x61878a});
  const slab = new T.MeshStandardMaterial({color:0xc4b9aa});
  const materials = [hand,metal,glass,edge,slab];
  const cube = new T.BoxGeometry();
  const oval=new T.CylinderGeometry(0.5,0.5,1,24).rotateZ(Math.PI/2);
  const root = new T.Group();
  let group;
  scene.add(root);
  // A shear maps a horizontal panel onto a slope without tilting its ends.
  function box(x,y,z,w,h,d,material,slope=0) {
    const mesh = new T.Mesh(material===hand && look.oval ? oval : cube,material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.set(w,0,0,x, slope,h,0,y, 0,0,d,z, 0,0,0,1);
    group.add(mesh);
  }
  const face = mount === "Face mount";
  const wall = mount === "Wall mount";
  const depth = 0;
  const profile = system==="Glass with base profile";
  for(const model of models) {
    group=new T.Group();
    root.add(group);
    group.position.set(model.x,model.y,model.z);
    group.rotation.y=model.angle;
    const {width,rise,spans}=model;
    const front=face ? -0.05 : 0.085;
    if (wall) box(width/2,rise/2+height/2,-0.16,width,height+0.45,0.1,slab,rise);
    else box(width/2,rise/2-0.065,front-0.24,width,0.13,0.48,slab,rise);
    for (const {x,y,dx,dy} of spans) {
      const center=x+dx/2, base=y+dy/2, railY=height-frame/2;
      box(center,base+railY,depth,dx,frame,frame*1.3,hand,dy);
      if (look.endCaps) for(const t of [0,1])
        box(x+t*dx,y+t*dy+railY,depth,0.009,frame*1.05,frame*1.35,hand);
      const count=Math.min(64,Math.max(1,Math.ceil(Math.hypot(dx,dy)/bay)));
      if (wall) for(let i=0;i<count;i++){
        const t=(i+0.5)/count;
        box(x+dx*t,y+dy*t+railY,-0.055,0.026,0.026,0.11,metal);
      }
      if (system==="Handrail only" || system==="Custom") continue;
      if (profile) box(center,base+(face?-0.045:0.055),depth,dx,0.11,0.085,metal,dy);
      const bottom=profile && !face ? 0.11 : 0.06;
      const paneHeight=Math.max(0.001,height-bottom-frame);
      for(let i=0;i<=count;i++) {
        const t=i/count, px=x+t*dx, py=y+t*dy;
        if (!profile) {
          const foot=face ? -0.12 : 0;
          box(px,py+(height+foot-frame)/2,depth,frame,height-foot-frame,frame,metal);
          if (!wall) box(px,py+(face?-0.06:0.008),face?-0.04:0,frame*2.4,face?0.12:0.016,face?0.02:frame*2.4,metal);
          if(system==="Glass with posts" || look.clamps)
            for(const f of [0.18,0.82]) box(px,py+bottom+paneHeight*f,0,frame*2,0.04,frame+0.01,metal);
        } else box(px,py+bottom+paneHeight/2,0,0.005,paneHeight,thickness+0.002,edge);
        if (i===count) break;
        if (system==="Metal bars") {
          const bars=Math.min(24,Math.ceil(dx/count/0.11));
          for(let j=1;j<bars;j++) {
            const f=(i+j/bars)/count;
            box(x+dx*f,y+dy*f+(height-frame)/2,depth,0.016,height-frame,0.016,metal);
          }
        } else {
          const f=(i+0.5)/count;
          box(x+dx*f,y+dy*f+bottom+paneHeight/2,depth,dx/count,paneHeight,thickness,glass,dy/count);
        }
      }
    }
  }
  const bounds=new T.Box3().setFromObject(root);
  root.position.copy(bounds.getCenter(new T.Vector3())).negate();
  const size=bounds.getSize(new T.Vector3());
  const radius=size.length()+1;
  camera.far = radius*8;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h) return;
    camera.updateMatrixWorld();
    const m=camera.matrixWorld.elements;
    const extent=i=>Math.abs(m[i])*size.x+Math.abs(m[i+1])*size.y+Math.abs(m[i+2])*size.z;
    const half=Math.max(extent(4),extent(0)*h/w)*0.59;
    camera.top=half; camera.bottom=-half;
    camera.right=half*w/h; camera.left=-camera.right;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  const view=(front=false)=>{
    camera.position.set(front?0:-0.42,front?0:models.length>1?0.75:0.32,1).multiplyScalar(radius*2);
    controls.update();
    draw();
  };
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    draw();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change",draw);
  resize();
  view();
  return {view, dispose(){
    observer.disconnect();
    controls.removeEventListener("change",draw);
    controls.dispose();
    cube.dispose();
    oval.dispose();
    materials.forEach(m=>m.dispose());
    renderer.dispose();
  }};
}
