import { prepare } from "../lib/kitchen-rendering/path-tracing";
import { fitAppliances } from "../components/design-studio/v2/details";
import { architecturalLight, finishResponse } from "../components/design-studio/v2/lighting";
import { Scene, MeshPhysicalMaterial, PerspectiveCamera } from "three";
import { buildEnvironment } from "../components/design-studio/v2/environment";
import { furnishings } from "../components/design-studio/v2/furnishings";
import { balcony, resizeSpace } from "../lib/kitchen-rendering/space";
import { catalog, fromSpace } from "../components/design-studio/v2/catalog";
import { bindSpace, replaceRailing } from "../components/design-studio/v2/space-scene";
import { estimate, propose } from "../components/design-studio/v2/ideas";
import { canStand } from "../components/design-studio/v2/walk";
import { walkStep } from "../components/design-studio/v2/walk";
import { bindProducts, cameraPose } from "../components/design-studio/v2/scene";
import { initial, decode, products, dimensions, price } from "../components/design-studio/v2/catalog";
import { expect, test } from "@playwright/test";
import { Box3, BoxGeometry, Raycaster, Texture, TextureLoader, Vector3 } from "three";
import { catalogueOptions } from "../lib/product-assets/catalogue-materials";
import { cabinetFinishes, materialAssetSchema, supportsSurface, worktopFinishes } from "../lib/product-assets/materials";
import { fitPhotoRoom, photoRoomSchema } from "../lib/kitchen-rendering/photo-layout";
import { buildKitchen, buildPhotoKitchen, metricBox } from "../lib/kitchen-rendering/geometry";
import { acquireMaterial, createAssignments } from "../lib/kitchen-rendering/surface-materials";
import { designSchema, sampleDesigns, selectFinish } from "../components/design-studio/designs";
import { approvedProduct, materialId, photographOnly, productId, variantId } from "./studio-fixtures";

test("material validation, metric scale and compatible surfaces", () => {
  expect(supportsSurface(cabinetFinishes.walnut, "worktop")).toBe(true);
  expect(supportsSurface(cabinetFinishes.oak, "backsplash")).toBe(false);
  for (const change of [{ metres: [0, 1] }, { metres: [Infinity, 1] }, { rotation: Infinity }, { roughness: 1.1 }]) {
    expect(materialAssetSchema.safeParse({ ...cabinetFinishes.oak, ...change }).success).toBe(false);
  }
  const box = metricBox(2, 1, 3, 0, [0, 0, 0]);
  const indices = new BoxGeometry().groups[2];
  const uv = box.attributes.uv;
  const vertices = [...new Set(Array.from({ length: indices.count }, (_, i) => box.index.getX(i + indices.start)))];
  expect(vertices.map((i) => uv.getX(i)).sort()).toEqual([-1, -1, 1, 1]);
  expect(vertices.map((i) => uv.getY(i)).sort()).toEqual([-1.5, -1.5, 1.5, 1.5]);
  box.dispose();
});

test("the corner layout has one configurable slab with sink and hob cutouts", () => {
  const kitchen = buildKitchen("corner");
  try {
    kitchen.root.updateMatrixWorld(true);
    const [slab] = kitchen.surfaces.worktop;
    expect(kitchen.surfaces.worktop).toHaveLength(1);
    const down = new Vector3(0, -1, 0);
    const hits = (x, z) => new Raycaster(new Vector3(x, 2, z), down).intersectObject(slab);
    expect(hits(0.06, -1.72)).toHaveLength(0);
    expect(hits(1.235, 0.20)).toHaveLength(0);
    for (const [x, z] of [[-1.3, -1.7], [1.34, 1.5]]) {
      const [hit] = hits(x, z);
      expect(hit.point.y).toBeCloseTo(0.925);
      expect(hit.uv.x).toBeCloseTo(x);
      expect(hit.uv.y).toBeCloseTo(-z);
    }
  } finally {
    kitchen.dispose();
  }
});

test("catalogue approval and variant identity survive persistence and independent assignment", () => {
  expect(catalogueOptions(photographOnly, "cabinet")).toEqual([]);
  expect(catalogueOptions({ ...approvedProduct, status: "archived" }, "cabinet")).toEqual([]);
  expect(catalogueOptions({ ...approvedProduct, assets: [{
    ...approvedProduct.assets[0],
    asset_metadata: { ...approvedProduct.assets[0].asset_metadata, textureStatus: "draft" },
  }] }, "cabinet")).toEqual([]);
  expect(catalogueOptions(approvedProduct, "worktop")).toEqual([]);
  const [option] = catalogueOptions(approvedProduct, "cabinet");
  expect(option.reference).toEqual({ materialId, productId, variantId });
  expect(materialAssetSchema.safeParse({ ...option.material, tint: "#c0ffee" }).success).toBe(false);

  const legacy = designSchema.parse({ id: "old", name: "Old", layout: "straight", cabinet: "charcoal", worktop: "walnut", floor: "concrete" });
  expect(legacy).toMatchObject({ cabinet: "charcoal", worktop: "walnut", floor: "concrete", backsplash: "subway", camera: "main", lighting: "daylight" });
  const saved = { ...sampleDesigns[0], catalogue: { cabinet: option.reference } };
  const updated = selectFinish(saved, "worktop", "marble");
  expect(selectFinish(updated, "worktop", "subway")).toBe(updated);
  expect(designSchema.parse(JSON.parse(JSON.stringify(updated)))).toEqual(updated);
  expect(updated.catalogue.cabinet).toEqual(option.reference);
  expect(selectFinish(updated, "cabinet", "oak").catalogue?.cabinet).toBeUndefined();
});

test("photo designs persist distinct room geometry and expose material surfaces", () => {
  const cabinet = { kind: "cabinet", x: 0, y: 0, z: -1.1, width: 1.5, height: 0.9, depth: 0.6 };
  const first = { width: 3.5, depth: 3, height: 2.7, parts: [cabinet] };
  const second = {
    width: 5, depth: 4, height: 2.7,
    parts: [cabinet, { ...cabinet, z: 0.6 }, { ...cabinet, kind: "worktop", y: 0.9, z: 0.6, height: 0.04 }],
  };
  const design = { ...sampleDesigns[0], layout: "photos" };
  expect(designSchema.safeParse(design).success).toBe(false);
  expect(designSchema.safeParse({ ...design, room: { ...first, parts: [{ ...cabinet, x: 4 }] } }).success).toBe(false);

  const rooms = [first, second].map((room) => {
    const saved = designSchema.parse(JSON.parse(JSON.stringify({ ...design, room })));
    return buildPhotoKitchen(saved.room);
  });
  try {
    expect(rooms.map(({ surfaces }) => surfaces.floor[0].geometry.parameters.width)).toEqual([3.5, 5]);
    expect(rooms.map(({ surfaces }) => surfaces.cabinet.filter(mesh => mesh.name === "cabinet").length)).toEqual([1, 2]);
    expect(rooms.map(({ surfaces }) => surfaces.cabinet.filter(mesh => mesh.name === "Inset front").length)).toEqual([3, 6]);
    expect(rooms[1].surfaces.worktop[0].position.z).toBe(0.6);
  } finally {
    rooms.forEach((room) => room.dispose());
  }
});

test("fits small photo estimates outside the floor without accepting detached geometry", () => {
  const cabinet = { kind: "cabinet", x: 1.9, y: 0, z: 0, width: 0.7, height: 0.9, depth: 0.6 };
  const room = { width: 4, depth: 3, height: 2.7, parts: [cabinet] };
  expect(photoRoomSchema.safeParse(room).success).toBe(false);
  const [fitted] = photoRoomSchema.parse(fitPhotoRoom(room)).parts;
  expect(fitted.x + fitted.width / 2).toBeCloseTo(2.06);
  expect(fitted.x - fitted.width / 2).toBeCloseTo(1.55);
  expect(photoRoomSchema.safeParse(fitPhotoRoom({ ...room, parts: [{ ...cabinet, x: 4 }] })).success).toBe(false);
});

test("modular geometry, async material isolation, shared maps and cleanup", async () => {
  const kitchen = buildKitchen("island");
  const original = TextureLoader.prototype.loadAsync;
  const disposed = new Set();
  let loadCount = 0;

  TextureLoader.prototype.loadAsync = async () => {
    loadCount++;
    const texture = new Texture();
    texture.addEventListener("dispose", () => { disposed.add(texture); });
    return texture;
  };

  let finish = () => {};
  const assignments = createAssignments(kitchen.surfaces, kitchen.fallback, 4, () => {}, (state) => {
    if (state === "ready") finish();
  });
  try {
    expect(kitchen.root.getObjectByName("Island countertop")).toBeTruthy();
    expect(kitchen.root.getObjectByName("Sink bowl bottom")).toBeTruthy();
    const door = kitchen.root.getObjectByName("Upper cabinet door");
    const geometry = door.geometry;
    const ready = new Promise((resolve) => { finish = resolve; });
    assignments.assign({ cabinet: cabinetFinishes.oak, worktop: worktopFinishes.marble });
    await ready;
    const counter = kitchen.surfaces.worktop[0].material;
    const oak = door.material;
    expect(oak.map?.repeat.x).toBeCloseTo(1 / 1.8);
    expect(oak.map?.colorSpace).toBe("srgb");
    expect(oak.normalMap?.colorSpace).toBe("");
    const lease = acquireMaterial(cabinetFinishes.oak, 4);
    expect(await lease.ready).toBe(oak);
    expect(loadCount).toBe(7);

    const switched = new Promise((resolve) => { finish = resolve; });
    assignments.assign({ cabinet: { ...cabinetFinishes.walnut, rotation: Math.PI / 2 } });
    await switched;
    expect(door.geometry).toBe(geometry);
    expect(door.material.map.rotation).toBeCloseTo(Math.PI / 2);
    expect(kitchen.surfaces.worktop[0].material).toBe(counter);
    expect(disposed.size).toBe(0);
    lease.release();
    expect(disposed.size).toBe(4);

    assignments.assign({ cabinet: null });
    expect(door.material).toBe(kitchen.fallback);
    expect(disposed.size).toBe(8);
  } finally {
    assignments.dispose();
    kitchen.dispose();
    TextureLoader.prototype.loadAsync = original;
  }
  expect(disposed.size).toBe(11);
});

test("superseded loads dispose their late textures", async () => {
  const original = TextureLoader.prototype.loadAsync;
  const textures = [];
  const pending = [];
  let disposals = 0;
  TextureLoader.prototype.loadAsync = () => new Promise((resolve) => { pending.push(resolve); });
  const lease = acquireMaterial(cabinetFinishes.oak, 2);
  try {
    lease.release();
    for (const resolve of pending) {
      const texture = new Texture();
      texture.addEventListener("dispose", () => { disposals++; });
      textures.push(texture);
      resolve(texture);
    }
    const discarded = await lease.ready;
    expect(discarded.map).toBeNull();
    expect(disposals).toBe(textures.length);
    expect(disposals).toBe(4);
  } finally {
    TextureLoader.prototype.loadAsync = original;
  }
});

test("gallery keeps its glass separate from selectable architectural finishes", () => {
  const design = designSchema.parse({ ...sampleDesigns[0], layout: "gallery" });
  const gallery = buildKitchen(design.layout);
  try {
    const rail = gallery.root.getObjectByName("Gallery balustrade");
    const panels = rail.children.filter(mesh => mesh.name === "Laminated glass panel");
    expect(panels).toHaveLength(3);
    expect(panels.every(mesh => mesh.material.transparent)).toBe(true);
    expect(rail.getObjectByName("Extruded base channel")).toBeTruthy();
    expect(rail.getObjectByName("Continuous handrail")).toBeTruthy();
    expect(gallery.root.getObjectByName("Sink drain")).toBeUndefined();
    for (const surface of Object.values(gallery.surfaces)) {
      expect(surface.length).toBeGreaterThan(0);
      expect(surface.some(mesh => panels.includes(mesh))).toBe(false);
    }
  } finally {
    gallery.dispose();
  }
});

test("catalogue assemblies and isolated spares preserve supplier identity and section size", () => {
  for (const [code, page, width, height, skus] of [
    ["CBP-01", 3, 68, 103, ["CBP 01 BRT","CBP 01 Cover","CBP 01 EC Bottom","CBP 01 EC Slotted"]],
    ["BRCV 63100", 6, 68.8, 103, ["BR 63100","SC 63100","EC 63100 F","EC 63100 SL"]],
    ["BRCV 82100", 7, 84.5, 101.5, ["BR 82100","SC 82100","EC 82100 F","EC 82100 SL"]],
  ]) {
    const design = { ...sampleDesigns[0], layout: "gallery", railing: code };
    expect(designSchema.safeParse({...design, spare:"unrelated"}).success).toBe(false);
    for (const spare of ["", ...skus]) {
      const saved = designSchema.parse({...design, spare});
      const gallery = buildKitchen(saved.layout, saved.railing, saved.spare);
      try {
        const rail = gallery.root.getObjectByName("Gallery balustrade");
        expect(rail.userData.page).toBe(page);
        for (const sku of spare ? [spare] : skus) {
          expect(rail.getObjectByName(sku).userData.parent).toBe(code);
        }
        if (spare) expect(rail.children).toHaveLength(1);
        if (spare === skus[2] || spare === skus[3]) {
          const size = new Box3().setFromObject(rail).getSize(new Vector3());
          expect(Math.abs(size.z*1000-width)).toBeLessThan(0.5);
          expect(Math.abs(size.y*1000-height)).toBeLessThan(0.5);
        }
      } finally { gallery.dispose(); }
    }
  }
});

test("handrail matching uses one published parent from the same document and page", async () => {
  const {resolveHandrails}=await import("../lib/catalogue/approved-railings.mjs");
  const part={sku:"CHR-3 End Cap",page:14,documentId:"core",supplier:"CORE"};
  const main={...part,sku:"CHR-3 Round"};
  expect(resolveHandrails([part,main])[0].parent).toBe(main.sku);
  expect(resolveHandrails([part,main,main])[0].parent).toBeUndefined();
  expect(resolveHandrails([part,{...main,documentId:"other"}])[0].parent).toBeUndefined();
  expect(resolveHandrails([part,{...main,page:17}])[0].parent).toBeUndefined();
  expect(resolveHandrails([{...part,parent:"existing"},main])[0].parent).toBe("existing");
});

test("saved Studio options retain distinct approved product IDs and configurations",()=>{
  const source={...sampleDesigns[0],layout:"gallery",railing:"CBP-01",railProduct:{
    id:productId,sku:"CBP-01",documentId:materialId,photoOnly:false,
  }};
  const parsed=designSchema.parse({...source, options:[source,{...source,cabinet:"walnut"}]});
  expect(parsed.options[0].railProduct.id).toBe(productId);
  expect(parsed.options[1].cabinet).toBe("walnut");
  expect(designSchema.safeParse({...source,options:Array(5).fill(source)}).success).toBe(false);
});

test("Studio 2.0 binds every item to independently selectable kitchen geometry", async () => {
  const kitchen = buildKitchen("island");
  try {
    const { nodes, picks } = bindProducts(kitchen);
    expect(nodes.size).toBe(products.length);
    for (const product of products) {
      const node = nodes.get(product.id);
      expect(node.meshes.length, product.name).toBeGreaterThan(0);
      expect(node.pulls.length > 0, product.name).toBe(product.handles);
      for (const mesh of node.meshes) {
        expect(mesh.userData.product).toBe(product.id);
        expect(picks.includes(mesh)).toBe(true);
      }
    }
  } finally { kitchen.dispose(); }
});

test("Studio 2.0 shares independent dimensions, prices and finishes and rejects invalid options", async () => {
  const project = initial();
  project.items[0] = [1, 2, "#edcba1", 2, 100, 50, 20];
  const copy = decode(JSON.stringify(project));
  expect(copy).toEqual(project);
  expect(dimensions(products[0], copy.items[0])).toEqual([630, 810, 322]);
  expect(copy.items[1]).toEqual(initial().items[1]);
  expect(price(products[0],copy.items[0])).not.toBe(price(products[0],initial().items[0]));
  project.items[0][0] = 5;
  expect(() => decode(JSON.stringify(project))).toThrow();
});

test("Studio 2.0 frames the cabinet bank across responsive boundaries", () => {
  for (const width of [360, 480, 481, 1024, 1025, 1440]) {
    const aspect = width / (width < 1025 ? 844 : 720);
    const { eye, target, span } = cameraPose("Overview", aspect);
    expect(span * aspect).toBeGreaterThanOrEqual(6.6);
    const widthAtTarget = 2 * eye.distanceTo(target) * Math.tan(26 * Math.PI / 180) * aspect;
    expect(eye.z).toBeLessThan(4.7);
    expect(widthAtTarget).toBeGreaterThan(Math.min(6, 4.7 * aspect));
    const plan = cameraPose("Plan", aspect);
    expect(plan.eye.y).toBeGreaterThan(2.81);
  }
});

test("walk-through respects the island, cabinet bank and window wall", () => {
  const start = { x: 0, z: 3.35 };
  expect(walkStep(start, 0, 6, 0).z).toBeGreaterThan(1.98);
  const left = walkStep(start, 0, 0, -2);
  const aisle = walkStep(left, 0, 4, 0);
  expect(aisle.z).toBeCloseTo(-0.65);
  expect(walkStep(aisle, 0, 4, 0).z).toBeGreaterThan(-1.08);
  expect(walkStep(aisle, Math.PI / 2, 4, 0).x).toBeGreaterThan(-2.92);
  expect(walkStep(aisle, -Math.PI / 2, 2, 0).x).toBeCloseTo(0);
});

test("picking the main counter or island from above targets only that slab", () => {
  const kitchen = buildKitchen("island");
  try {
    const { picks } = bindProducts(kitchen);
    kitchen.root.updateMatrixWorld(true);
    for (const [z, id] of [[-1.58, "counter"], [0.42, "slab"]]) {
      const ray = new Raycaster(new Vector3(0, 1.5, z), new Vector3(0, -1, 0));
      expect(ray.intersectObjects(picks, false)[0].object.userData.product).toBe(id);
    }
  } finally { kitchen.dispose(); }
});

test("balcony geometry follows corrected slab dimensions and replaces only one section", () => {
 const space = resizeSpace(balcony,6,3,3);
 const scene = buildPhotoKitchen(space.room);
 const {nodes,picks} = bindSpace(scene,space);
 const config=fromSpace(space);
 try {
  for(const [i,p] of catalog(space).entries()){
    const node=nodes.get(p.id);
    if(p.id.startsWith("rail"))replaceRailing(scene.root,space.room,node,picks,p.id,config.items[i]);
    expect(node.meshes.length,p.id).toBeGreaterThan(0);
  }
  const front=nodes.get("railFront"), left=nodes.get("railLeft");
  const before=left.group;
  expect(front.group.position.z).toBeCloseTo(1.44);
  expect(left.group.position.x).toBeCloseTo(-2.94);
  const previous=front.meshes[0];
  replaceRailing(scene.root,space.room,front,picks,"railFront",[0,0,"#ffffff",1,200,50,20]);
  expect(left.group).toBe(before);
  expect(picks).not.toContain(previous);
  expect(front.group.position.z).toBeGreaterThan(1.5);
  expect(canStand(space.room,0,0)).toBe(true);
  expect(canStand(space.room,0,1.6)).toBe(false);
  expect(decode(JSON.stringify(config))).toEqual(config);
 }finally{
 for(const node of nodes.values()){node.mat?.dispose();node.glass?.dispose();}
 scene.dispose();
 }
});

test("photo room counter picks are independent and missing surfaces do not create phantom products",()=>{
 const space={...balcony,type:"Kitchen",edges:[],room:{...balcony.room,parts:[-1,1].map(x=>({x,y:.9,z:0,width:1,depth:.6,height:.04,kind:"worktop"}))}};
 const scene=buildPhotoKitchen(space.room);
 try{
 const {nodes}=bindSpace(scene,space);
 expect(nodes.size).toBe(3);
 expect(nodes.get("part0").meshes[0].position.x).toBe(-1);
 expect(nodes.get("part1").meshes[0].position.x).toBe(1);
 }finally{scene.dispose();}
});

test("design alternatives honour the budget or return the cheapest specification",()=>{
 for(const original of [initial(),fromSpace(balcony)]){
 const saved=JSON.stringify(original);
 const minimum=estimate(propose({...original,budget:1},3));
 for(const budget of [minimum,minimum+5000,minimum*2]){
 for(let style=0;style<4;style++){
 const candidate=propose({...original,budget},style);
 expect(estimate(candidate)).toBeLessThanOrEqual(budget);
 expect(decode(JSON.stringify(candidate))).toEqual(candidate);
 expect(candidate.space).toBe(original.space);
 }
 }
 expect(JSON.stringify(original)).toBe(saved);
 }
});

test("connected apartment leaves a walkable terrace doorway and blocks furniture and glass",()=>{
 const set=buildEnvironment(undefined,()=>{});
 try{
 const step=(x,z,forward,right)=>walkStep({x,z},0,forward,right,undefined,set.obstacles);
 expect(step(0,3.35,-3,0).z).toBeCloseTo(6.35);
 expect(step(2,3.35,-3,0).z).toBeLessThan(4.7);
 expect(step(2,.65,0,3).x).toBeLessThan(3.2);
 expect(step(0,6,-4,0).z).toBeLessThan(7.24);
 set.setMode("designed");expect(set.decor.visible).toBe(false);
 set.setMode("styled");expect(set.decor.visible).toBe(true);
 }finally{set.dispose();}
});

test("staging an uploaded room protects captured geometry and skips occupied floor space",()=>{
 const snapshot=JSON.stringify(balcony);
 const set=buildEnvironment(balcony,()=>{});
 try{
 set.setMode("original");expect(set.shell.visible||set.decor.visible).toBe(false);
 set.setMode("styled");expect(set.obstacles.length).toBeGreaterThan(0);
 expect(JSON.stringify(balcony)).toBe(snapshot);
 const room={...balcony.room,parts:[{kind:"cabinet",x:0,y:0,z:0,width:4.8,depth:2.2,height:1}]};
 expect(furnishings({...balcony,room})).toEqual([]);
 }finally{set.dispose();}
});

test("legacy kitchen links retain pricing and furnishings are opt-in across saves and proposals",()=>{
 const project=initial();
 const legacy={...project,items:project.items.slice(0,-1)};
 const restored=decode(JSON.stringify(legacy));
 expect(restored).toEqual(project);
 expect(price(catalog().at(-1),restored.items.at(-1))).toBe(0);
 const dining=furnishings().find(p=>p.kind==="dining");
 const withDining=decode(JSON.stringify({...project,extras:[dining.id]}));
 expect(estimate(withDining)-estimate(project)).toBe(dining.price);
 expect(propose(withDining,0).extras).toEqual([dining.id]);
});

test("studio lighting comes from the fitted window and practical fixtures",()=>{
 const scene=new Scene();
 const switchLight=architecturalLight(scene);
 switchLight(0);
 const daylight=scene.getObjectByName("Window sky");
 const pendant=scene.getObjectByName("Island pendant");
 expect(daylight.isRectAreaLight).toBe(true);
 expect(daylight.position.x).toBeCloseTo(-3.11);
 const sky=daylight.intensity;
 const island=pendant.intensity;
 switchLight(2);
 expect(daylight.intensity).toBeLessThan(sky);
 expect(pendant.intensity).toBeGreaterThan(island);
 const room=new Scene();
 architecturalLight(room,balcony.room)(0);
 expect(room.getObjectByName("Cabinet strip")).toBeUndefined();
 expect(room.getObjectByName("Window sky").width).toBeCloseTo(3.4);
});

test("finishes preserve distinct surface responses and soften relief on polished stone",()=>{
 const matte=new MeshPhysicalMaterial();
 const polished=new MeshPhysicalMaterial();
 finishResponse(matte,cabinetFinishes.oak,0);
 finishResponse(polished,worktopFinishes.marble,4);
 expect(matte.roughness).toBeGreaterThan(polished.roughness);
 expect(polished.clearcoat).toBeGreaterThan(matte.clearcoat);
 expect(polished.normalScale.x).toBeLessThan(matte.normalScale.x);
 matte.dispose();polished.dispose();
});

test("sofa keeps its woven upholstery when either countertop changes", () => {
  const set = buildEnvironment(undefined, () => {});
  const kitchen = buildKitchen("island");
  try {
    const seats = set.decor.children.filter(m => m.material?.name === "Sofa • woven petrol blue");
    expect(seats).toHaveLength(7);
    const fabric = seats[0].material;
    expect(fabric.map.isDataTexture).toBe(true);
    expect(fabric.sheen).toBeGreaterThan(0);
    expect(fabric.roughness).toBeGreaterThan(0.9);
    const { nodes } = bindProducts(kitchen);
    for (const id of ["counter", "slab"]) {
      for (const mesh of nodes.get(id).meshes) {
        expect(mesh.material).not.toBe(fabric);
        expect(mesh.material.map).not.toBe(fabric.map);
        mesh.material.color.set(0xffffff);
      }
    }
    expect(fabric.color.getHex()).toBe(0x476971);
  } finally {
    kitchen.dispose();
    set.dispose();
  }
});

test("appliance switches operate independently of the counter and each other", () => {
  const kitchen = buildKitchen("island");
  const { picks } = bindProducts(kitchen);
  const controls = fitAppliances(kitchen.root, picks);
  const find = name => kitchen.root.getObjectByName(name);
  try {
    for (const name of ["Hob", "Oven", "Hood light", "Fridge display"]) {
      expect(picks.includes(find(name+" switch"))).toBe(true);
      expect(find(name+" switch").userData.switchName).toBe(name);
    }
    kitchen.root.updateMatrixWorld(true);
    for (const aspect of [390/844, 768/1024, 1440/900]) {
      const camera = new PerspectiveCamera(52, aspect, .025, 70);
      camera.position.set(1.35, 1.55, -.48);
      camera.lookAt(find("Appliance switches").position);
      camera.updateMatrixWorld();
      const ray = new Raycaster();
      for (const name of ["Oven", "Hob", "Hood light", "Fridge display"]) {
        const point = find(name+" switch").getWorldPosition(new Vector3()).project(camera);
        expect(Math.abs(point.x)).toBeLessThan(1);
        ray.setFromCamera(point, camera);
        expect(ray.intersectObjects(picks,false)[0].object.userData.switchName).toBe(name);
      }
    }
    expect(find("Main countertop").userData.switchName).toBeUndefined();
    expect(find("Oven glass").userData.switchName).toBe("Oven");
    expect(find("Hood light switch").children).toHaveLength(0);
    expect(find("Fridge display switch").children).toHaveLength(0);
    expect(find("Oven indicator").material.emissive.getHex()).toBe(0);
    expect(find("Oven interior").visible).toBe(false);
    controls.toggle("Oven");
    controls.toggle("Hob");
    expect(find("Oven indicator").material.emissive.getHex()).toBe(0xff0000);
    expect(find("Hob indicator").material.emissive.getHex()).toBe(0xff0000);
    controls.toggle("Hood light");
    controls.toggle("Fridge display");
    expect(find("Temperature display").material.emissive.getHex()).toBe(0);
    expect(find("Task light").material.emissive.getHex()).toBeTruthy();
    expect(find("Hob ring").material.emissive.getHex()).toBeTruthy();
    controls.toggle("Hob");
    expect(find("Hob ring").material.emissive.getHex()).toBe(0);
    expect(find("Oven interior").visible).toBe(true);
  } finally {controls.dispose(); kitchen.dispose();}
});

test("courtyard slab includes the waterfall ends and stays independent of the rear run", () => {
  const kitchen = buildKitchen("island", undefined, undefined, true);
  try {
    const { nodes } = bindProducts(kitchen);
    const ends = nodes.get("slab").meshes.filter(m => m.name === "Island waterfall");
    expect(ends).toHaveLength(2);
    for (const end of ends) {
      expect(end.userData.product).toBe("slab");
      expect(nodes.get("counter").meshes.includes(end)).toBe(false);
      expect(new Box3().setFromObject(end).min.y).toBeCloseTo(0);
    }
    const sky = kitchen.root.getObjectByName("Ceiling");
    expect(new Box3().setFromObject(sky).min.x).toBeCloseTo(-3.3);
    expect(kitchen.root.children.filter(m => m.name === "Pendant glass")).toHaveLength(3);
  } finally { kitchen.dispose(); }
});

test("PhotoGenie renders at a fixed pixel budget regardless of the preview size",async()=>{
 const {photoScale}=await import("../components/design-studio/v2/scene");
 for(const [w,h] of [[390,844],[768,1024],[1280,720],[2560,1440]]){
   const scale=photoScale(w,h,4096);
   expect(w*h*scale**2).toBeLessThanOrEqual(3200001);
   expect(Math.max(w,h)*scale).toBeGreaterThan(2000);
   expect(Math.max(w,h)*photoScale(w,h,2048)).toBeLessThanOrEqual(2048);
 }
});

test("PhotoGenie keeps physical surfaces and a switched-on local hood light",async()=>{

 const kitchen=buildKitchen("island",undefined,undefined,true);
 const {picks}=bindProducts(kitchen);
 const controls=fitAppliances(kitchen.root,picks);
 const scene=new Scene();
 scene.add(kitchen.root);
 const owned=[];
 try{
   controls.toggle("Hood light");
   const photo=prepare(scene,"island","daylight",owned);
   const lamp=photo.children.find(o=>o.isSpotLight);
   expect(lamp.intensity).toBe(3);
   expect(lamp.position.y).toBeCloseTo(1.683);
   expect(lamp.target.position.y).toBeCloseTo(.943);
   const glass=photo.getObjectByName("Induction glass").material;
   expect(glass.isMeshPhysicalMaterial).toBe(true);
   expect(glass.clearcoat).toBeCloseTo(.85);
 }finally{owned.forEach(x=>x.dispose());controls.dispose();kitchen.dispose();}
});
