import { resolveHandrails } from "../lib/catalogue/approved-railings.mjs";
import { planTour, poseTour, shotTime } from "../components/design-studio/v2/tour";
import { walkable } from "../components/design-studio/v2/walk";
import { createReveal, revealPhase, revealDuration } from "../components/design-studio/v2/reveal";
import { inspectLayout,alignFloor,edgeConflicts,reviewViews,inspectPixels } from "../components/design-studio/v2/quality";
import { inspectMeshes,reviewCamera } from "../components/design-studio/v2/scene-review";
import { startingProject } from "../components/design-studio/v2/starters";
import { spaces } from "../lib/kitchen-rendering/space";
import { newOnboarding, setupTransition } from "../lib/onboarding/model";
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
    expect(find("Extractor baffle").userData.switchName).toBe("Hood light");
    expect(find("Oven convection guard").parent).toBe(find("Oven interior"));
    expect(find("Appliance switches").children.filter(c => c.name === "Rocker recess")).toHaveLength(4);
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
   expect(w*h*scale**2).toBeLessThanOrEqual(2100001);
   expect(Math.max(w,h)*scale).toBeGreaterThan(1650);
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

test("kitchen has no exterior scenery and the breakfast setting is optional and clear of the hob", () => {
  const set = buildEnvironment(undefined, () => {});
  try {
    expect(set.shell.getObjectByName("Planted courtyard")).toBeUndefined();
    expect(set.shell.getObjectByName("Terrace garden")).toBeUndefined();
    const station = set.decor.getObjectByName("Espresso machine");
    const bounds = new Box3().setFromObject(station);
    expect(bounds.min.y).toBeCloseTo(.925);
    expect(bounds.max.x).toBeLessThan(-2.19);
    const towel = new Box3().setFromObject(set.decor.getObjectByName("Linen tea towel"));
    expect(towel.min.x).toBeGreaterThan(.913);
    expect(towel.min.y).toBeLessThan(.885);
    set.setMode("designed");
    const visible = [];
    set.root.traverseVisible(o => visible.push(o.name));
    expect(visible).not.toContain("Courtyard canopy");
    expect(visible).not.toContain("Espresso machine");
    expect(visible).not.toContain("Linen tea towel");
  } finally { set.dispose(); }
});

test("the fridge doors share display control and stay separate from the surround", () => {
  const kitchen = buildKitchen("island", undefined, undefined, true);
  const {picks} = bindProducts(kitchen);
  const controls = fitAppliances(kitchen.root,picks);
  try {
    const doors = picks.filter(o=>o.name==="Refrigerator upper door");
    expect(doors).toHaveLength(2);
    for(const door of doors) expect(door.userData.switchName).toBe("Fridge display");
    const left = new Box3().setFromObject(doors[0]);
    const right = new Box3().setFromObject(doors[1]);
    expect(right.min.x-left.max.x).toBeCloseTo(.006,4);
    expect(kitchen.root.getObjectByName("Refrigerator cabinet side").userData.product).toBe("tower");
  } finally {controls.dispose();kitchen.dispose();}
});

test("courtyard joinery preserves panel picks and wraps timber around woven seats", () => {
  const kitchen = buildKitchen("island", undefined, undefined, true);
  const set = buildEnvironment(undefined, () => {});
  try {
    const { nodes } = bindProducts(kitchen);
    const panels = nodes.get("panels").meshes.filter(o => o.name === "Island rear panel");
    expect(panels).toHaveLength(3);
    for (const panel of panels) {
      const {position, uv1, uv2} = panel.geometry.attributes;
      expect(uv1.count).toBe(position.count);
      expect(uv2.count).toBe(position.count);
      expect(new Set(Array.from({length:position.count}, (_,i)=>position.getZ(i))).size).toBeGreaterThan(3);
    }
    const stools = kitchen.root.children.filter(o => o.name === "Counter stool");
    expect(stools).toHaveLength(2);
    for (const stool of stools) {
      set.dressStool(stool);
      stool.updateMatrixWorld(true);
      const rail = stool.getObjectByName("Bentwood rail");
      expect(rail.material).toBe(stool.getObjectByName("Tapered leg").material);
      expect(stool.getObjectByName("Leather seat").material.map.isDataTexture).toBe(true);
      expect(new Box3().setFromObject(rail).min.z).toBeGreaterThan(1.34);
    }
  } finally { kitchen.dispose(); set.dispose(); }
});

test("all showroom starting spaces survive onboarding and project sharing", async () => {
  for (const startingSpace of spaces) {
    const state = setupTransition({...newOnboarding(), startingSpace}, "profile", "completed", "now");
    const saved = setupTransition(state, "finish", "completed", "later");
    expect(saved.startingSpace).toBe(startingSpace);
    const project = startingProject(saved.startingSpace);
    expect(decode(JSON.stringify(project))).toEqual(project);
    expect(project.space?.type ?? "Kitchen").toBe(startingSpace);
    expect(project.items).toHaveLength(catalog(project.space).length);
    if (startingSpace === "Bedroom") expect(furnishings(project.space).some(p=>p.kind==="bed")).toBe(true);
    if (startingSpace === "Living room") expect(furnishings(project.space).some(p=>p.kind==="seating")).toBe(true);
  }
  expect(startingProject()).toEqual(initial());
});

test("sun follows openings and outdoor spaces use sky instead of ceiling fill", async () => {
  const { daylightRig } = await import("../components/design-studio/v2/lighting");
  const bedroom = startingProject("Bedroom").space;
  expect(daylightRig(bedroom).direction.x).toBeLessThan(0);
  bedroom.room.parts.find(p=>p.kind==="window").x *= -1;
  expect(daylightRig(bedroom).direction.x).toBeGreaterThan(0);
  bedroom.room.parts = bedroom.room.parts.filter(p=>p.kind!=="window");
  expect(daylightRig(bedroom).power).toBe(0);
  const scene = new Scene();
  const set = architecturalLight(scene, balcony.room, daylightRig(balcony).outdoor);
  set(0);
  const sky = scene.getObjectByName("Open sky");
  const day = sky.intensity;
  set(2);
  expect(sky.intensity).toBeLessThan(day);
  expect(scene.getObjectByName("Ceiling bounce")).toBeUndefined();
});

test("all five railing profiles remain selectable with either mounting method", () => {
  const root = new Scene(), node = {}, picks = [];
  for (const style of [0,1,2,3,4]) {
    for (const mount of [0,1]) {
      const old = node.meshes ?? [];
      replaceRailing(root, balcony.room, node, picks, "railRight", [style,1,"#ffffff",mount,125,78,30]);
      const bounds = new Box3().setFromObject(node.group);
      expect(bounds.max.y).toBeCloseTo(1.125,4);
      expect(bounds.min.y < -.01).toBe(Boolean(mount));
      expect(node.meshes.length).toBeLessThanOrEqual(5);
      expect(picks.length).toBe(node.meshes.length);
      expect(picks.every(o=>o.userData.product==="railRight" && !old.includes(o))).toBe(true);
      expect(!!node.group.getObjectByName("Polished glass edge")).toBe(style>=3);
      if (style>=3) {
        const resources=[];
        const photo=prepare(root,"photos","daylight",resources,balcony.room);
        const pane=photo.getObjectByName("Balustrade glass");
        expect(pane.material.transmission**2).toBeCloseTo(.78);
        expect(node.glass.transmission).toBeCloseTo(.78);
        expect(node.glass.opacity).toBe(1);
        expect(node.glass.metalness).toBe(0);
        expect(node.glass.thickness).toBeCloseTo(.014);
        expect(node.glass.ior).toBeCloseTo(1.52);
        resources.forEach(r=>r.dispose());
      }
    }
  }
  node.meshes.forEach(o=>o.geometry.dispose());
  [node.mat,node.glass,...node.trim].forEach(m=>m.dispose());
});

test("exterior context stays outside the editable deck and respects a free rear edge", () => {
  for (const type of ["Balcony", "Terrace"]) {
    const space = startingProject(type).space;
    if (type === "Terrace") space.edges.push("Back");
    const set = buildEnvironment(space, () => {});
    try {
      const building = set.shell.getObjectByName("Building exterior");
      const bounds = new Box3().setFromObject(building);
      if (type === "Balcony") expect(bounds.max.x).toBeGreaterThan(space.room.width / 2);
      else expect(bounds.max.y).toBeLessThan(0);
      const fascia = building.getObjectByName("Stone slab fascia");
      expect(new Box3().setFromObject(fascia).max.y).toBeCloseTo(-.12);
      expect(set.shell.getObjectByName("Lower garden")).toBeUndefined();
      expect(set.shell.getObjectByName("Courtyard canopy")).toBeUndefined();
      expect(set.obstacles.length).toBe(furnishings(space).length);
      set.setMode("original");
      expect(set.shell.visible).toBe(false);
      set.setMode("designed");
      expect(set.shell.visible).toBe(true);
    } finally {set.dispose();}
  }
});

test("living room decor respects existing furniture, walking clearance and design mode",()=>{
 const space=startingProject("Living room").space;
 const set=buildEnvironment(space,()=>{});
 try {
  const table=set.decor.getObjectByName("Oval coffee table");
  expect(table).toBeTruthy();
  expect(set.decor.getObjectByName("Reading light").isPointLight).toBe(true);
  expect(set.decor.getObjectByName("Woven throw")).toBeTruthy();
  expect(set.decor.getObjectByName("Bound spine")).toBeTruthy();
  expect(set.decor.getObjectByName("Terracotta vase").material.bumpMap.isDataTexture).toBe(true);
  expect(set.decor.getObjectByName("Olive arrangement").children.filter(c => c.name === "Olive leaf")).toHaveLength(27);
  expect(set.obstacles.some(p=>p.z===table.position.z)).toBe(true);
  const start={x:0,z:1.25};
  expect(walkStep(start,0,1.4,0,space.room,set.obstacles).z).toBeGreaterThan(.41);
  expect(walkStep({x:-.9,z:1.25},0,1.4,0,space.room,set.obstacles).z).toBeLessThan(0);
  set.setMode("designed");
  const visible=[];
  set.root.traverseVisible(o=>visible.push(o.name));
  expect(visible).not.toContain("Reading light");
  expect(visible).not.toContain("Media wall");
 } finally {set.dispose();}
 space.room.parts.push({kind:"fixture",x:0,y:0,z:0,width:1,height:.62,depth:.55});
 const blocked=buildEnvironment(space,()=>{});
 try{expect(blocked.decor.getObjectByName("Oval coffee table")).toBeUndefined();}
 finally{blocked.dispose();}
});

test("dining room has four complete settings and dimmable pendant",()=>{
 const set=buildEnvironment(undefined,()=>{});
 try{
  const items=set.decor.children;
  for(const name of ["Water tumbler","Dinner plate"])expect(items.filter(m=>m.name===name)).toHaveLength(4);
  const lamp=set.decor.getObjectByName("Dining light");
  set.light(0);
  const daylight=lamp.intensity;
  set.light(2);
  expect(lamp.intensity).toBeGreaterThan(daylight);
 }finally{set.dispose();}
});

test("salon sofa replaces the fallback within the existing footprint in both renderers", async () => {
  const { readFile } = await import("node:fs/promises");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const bytes = await readFile("public/models/salon.glb");
  const space = startingProject("Living room").space;
  const set = buildEnvironment(space, () => {}, () =>
    new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, ""),
  );
  const resources = [];
  try {
    await set.ready;
    set.setMode("styled");
    const sofa = set.decor.getObjectByName("Salon sofa");
    expect(sofa).toBeTruthy();
    expect(set.decor.getObjectByName("Soft scatter cushion")).toBeUndefined();
    const bounds = new Box3().setFromObject(sofa);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeLessThanOrEqual(1.96);
    expect(size.z).toBeLessThanOrEqual(0.88);
    expect(bounds.min.y).toBeCloseTo(0);
    const photo = prepare(set.root, "photos", "daylight", resources, space.room);
    for (const name of ["Velour", "Flax", "Clay_linen", "Cord", "Walnut", "Bronze"]) {
      const mesh = sofa.getObjectByName(name);
      expect(photo.getObjectByName(name).geometry.attributes.position.count)
        .toBe(mesh.geometry.attributes.position.count);
    }
    expect(photo.getObjectByName("Velour").material.map.isDataTexture).toBe(true);
  } finally {
    resources.forEach(resource => resource.dispose());
    set.dispose();
  }
});

test("picture and cabinet lighting follow styling, ceiling clearance and photo presets", () => {
  const space = startingProject("Living room").space;
  const set = buildEnvironment(space, () => {});
  const scene = new Scene();
  const resources = [];
  try {
    scene.add(set.root);
    set.setMode("styled");
    set.light(0);
    const picture = set.decor.getObjectByName("Picture light");
    expect(picture.isRectAreaLight).toBe(true);
    const daylight = picture.intensity;
    set.light(2);
    expect(picture.intensity).toBeGreaterThan(daylight);
    const photo = prepare(scene, "photos", "warm", resources, space.room);
    expect(photo.getObjectByName("Picture light").intensity).toBe(picture.intensity);
    expect(photo.children.filter(c => c.name === "Shelf wash")).toHaveLength(4);
    expect(photo.getObjectByName("River study")).toBeTruthy();
    set.setMode("designed");
    const bare = prepare(scene, "photos", "warm", resources, space.room);
    expect(bare.getObjectByName("Shelf wash")).toBeUndefined();
    expect(bare.getObjectByName("Picture light")).toBeUndefined();
  } finally {
    resources.forEach(r => r.dispose());
    set.dispose();
  }
  space.room.parts.push({kind:"fixture", x:0, y:2.1, z:-1.9, width:1, height:0.2, depth:0.2});
  const occupied = buildEnvironment(space, () => {});
  try {
    expect(occupied.decor.getObjectByName("Picture light")).toBeUndefined();
    expect(occupied.decor.getObjectByName("River study")).toBeTruthy();
  } finally { occupied.dispose(); }
});

test("studio glazing keeps the exterior private across view modes and photo preparation", () => {
  for (const type of ["Kitchen", "Living room", "Bedroom", "Bathroom", "Terrace", "Balcony"]) {
    const space = startingProject(type).space;
    const room = space ? buildPhotoKitchen(space.room, true) : buildKitchen("island", undefined, undefined, true);
    const set = buildEnvironment(space, () => {});
    const scene = new Scene();
    scene.add(room.root, set.root);
    const owned = [];
    try {
      for (const mode of ["original", "designed", "styled"]) {
        set.setMode(mode);
        const visible = new Set();
        scene.traverseVisible(o => {
          visible.add(o.name);
          if (o.name === "window" || o.name === "Exposed window glazing")
            expect(o.material.map).toBeNull();
        });
        for (const name of ["Courtyard view", "Lower garden", "Courtyard canopy", "Terrace garden"])
          expect(visible.has(name)).toBe(false);
      }
      const photo = prepare(scene, "photos", "daylight", owned, space?.room);
      expect(photo.background.isColor).toBe(true);
      if (type === "Living room") {
        expect(photo.getObjectByName("Voile diffuser").material.castShadow).toBe(false);
        expect(photo.getObjectByName("Voile diffuser").geometry.attributes.color.itemSize).toBe(4);
        expect(photo.getObjectByName("window").material.emissiveMap).toBeNull();
      }
    } finally {
      owned.forEach(r => r.dispose());
      set.dispose();
      room.dispose();
    }
  }
});

test("salon cloth clears the seat and polished stone retains its finish in PhotoGenie", () => {
  const space = startingProject("Living room").space;
  const set = buildEnvironment(space, () => {});
  const owned = [];
  try {
    set.setMode("styled");
    const photo = prepare(set.root, "photos", "daylight", owned, space.room);
    for (const root of [set.decor, photo]) {
      const cloth = root.getObjectByName("Woven throw").geometry;
      const vertices = cloth.attributes.position;
      const columns = 57;
      let clearance = Infinity;
      for (let i = columns * 42; i < vertices.count; i++)
        clearance = Math.min(clearance, vertices.getZ(i));
      expect(clearance).toBeGreaterThan(0.44);
      expect(vertices.getY(vertices.count - 1)).toBeGreaterThan(0.1);
      expect(root.getObjectByName("Throw binding")).toBeTruthy();
      const polish = root.getObjectByName("Oval coffee table").material.roughnessMap;
      expect(polish.isDataTexture).toBe(true);
      expect(new Set(polish.image.data.slice(0, 2048)).size).toBeGreaterThan(20);
    }
  } finally {
    owned.forEach(resource => resource.dispose());
    set.dispose();
  }
});

test("living daylight spans the measured opening and survives PhotoGenie preparation", () => {
  const { room } = startingProject("Living room").space;
  const windowPart = room.parts.find(p => p.kind === "window");
  const scene = new Scene();
  const preset = architecturalLight(scene, room, false, true);
  preset(0);
  const owned = [];
  try {
    const photo = prepare(scene, "photos", "daylight", owned, room);
    for (const view of [scene, photo]) {
      const sky = view.getObjectByName("Window sky");
      const ground = view.getObjectByName("Ground reflection");
      expect(sky.intensity).toBeGreaterThan(ground.intensity);
      expect(sky.position.y + sky.height / 2).toBeCloseTo(windowPart.y + windowPart.height);
      expect(sky.position.y - sky.height / 2).toBeCloseTo(ground.position.y + ground.height / 2);
      expect(ground.position.y - ground.height / 2).toBeCloseTo(windowPart.y);
      expect(sky.width).toBeCloseTo(windowPart.depth);
    }
    preset(2);
    expect(scene.getObjectByName("Window sky").intensity).toBeLessThan(0.3);
    expect(photo.getObjectByName("Window sky").intensity).toBeGreaterThan(4);
  } finally {
    owned.forEach(resource => resource.dispose());
  }
});

test("studio photo lens preserves aim, verticals and the interactive camera", async () => {
  const { studioProof } = await import("../components/design-studio/v2/lighting");
  const { captureLens } = await import("../lib/kitchen-rendering/path-tracing");
  for (const aspect of [390/844, 768/1024, 16/9]) {
    const camera = new PerspectiveCamera(52, aspect, .025, 70);
    const target = new Vector3(-.067, .805, -1.24);
    camera.position.set(.312, 1.1, 2.04);
    camera.lookAt(target);
    const proof = studioProof(camera, "Overview", target, 0);
    const lens = captureLens(proof);
    expect(lens.projectionMatrix.equals(proof.projectionMatrix)).toBe(true);
    expect(target.clone().project(lens).lengthSq()).toBeLessThan(1);
    expect(target.clone().project(lens).y).toBeCloseTo(0, 5);
    const tableFoot = new Vector3(.25, .014, .145);
    expect(tableFoot.project(lens).y).toBeGreaterThan(-.96);
    expect(lens.getWorldDirection(new Vector3()).y).toBeCloseTo(0, 6);
    expect(lens.bokehSize).toBeCloseTo(lens.getFocalLength()/7.1);
    expect(lens.focusDistance).toBeCloseTo(camera.position.distanceTo(target));
    expect(captureLens(studioProof(camera, "Focus", target, 0)).fStop).toBe(4);
    expect(studioProof(camera, "Walk", target, 0).userData.photoLens).toBeUndefined();
    expect(camera.view).toBeNull();
    expect(camera.fov).toBe(52);
  }
});

test("six styled spaces preserve decor visibility and photo geometry", () => {
  for (const [type, names] of [
    ["Kitchen", ["Porcelain cup", "Extractor canopy"]],
    ["Bedroom", ["Linen pillow", "Woven duvet", "Folded linen", "Channel headboard", "Voile diffuser"]],
    ["Bathroom", ["Vessel basin", "Basin mixer", "Vanity mirror"]],
    ["Balcony", ["Saucer", "Porcelain cup", "Sliding door pull", "Window lintel"]],
    ["Terrace", ["Porcelain cup", "Soft scatter cushion"]],
    ["Living room", ["Terracotta vase", "Woven throw"]],
  ]) {
    const space = startingProject(type).space;
    const set = buildEnvironment(space, () => {});
    const kitchen = space ? buildPhotoKitchen(space.room, true, type !== "Bathroom") : buildKitchen("island", undefined, undefined, true);
    const scene = new Scene();
    scene.add(set.root, kitchen.root);
    const owned = [];
    try {
      set.setMode("styled");
      const photo = prepare(scene, space ? "photos" : "island", "daylight", owned, space?.room);
      for (const name of names) expect(photo.getObjectByName(name), type+" "+name).toBeTruthy();
      set.setMode("designed");
      const visible = new Set();
      set.root.traverseVisible(obj => visible.add(obj.name));
      expect(visible.has(names[0])).toBe(false);
    } finally {
      owned.forEach(r => r.dispose());
      set.dispose();
      kitchen.dispose();
    }
  }
});

test("stepped balcony retains calibrated edges, net floor and walk limits after sharing", () => {
  const space = structuredClone(balcony);
  space.room.left = {width: 1, depth: .8};
  space.room.right = {width: .6, depth: .5};
  space.edges.push("Left return", "Left recess", "Right return", "Right recess");
  space.sources = {width:"Label",depth:"Scale",height:"Entered"};
  const restored = decode(JSON.stringify(fromSpace(space))).space;
  expect(restored).toEqual(space);
  const list = catalog(restored);
  expect(list.slice(0,7).map(p=>p.size[0])).toEqual([3200,1400,1700,800,1000,500,600]);
  expect(list.find(p=>p.id==="floor").price).toBe(Math.round(9.46*1400));
  expect(canStand(space.room,-2,.8)).toBe(false);
  expect(canStand(space.room,0,.8)).toBe(true);
  const scene=buildPhotoKitchen(restored.room);
  try {
    expect(scene.surfaces.floor).toHaveLength(3);
    const node={meshes:[]};
    replaceRailing(scene.root,space.room,node,[],"railLeft return",[3,1,"#ffffff",0,100,65,30]);
    expect(node.group.position.x).toBeCloseTo(-1.34);
    expect(node.group.position.z).toBeCloseTo(.7);
    const components=node.meshes.flatMap(mesh=>mesh.geometry.userData.components);
    expect(new Set(components.map(p=>p.id)).size).toBe(components.length);
    expect(components.filter(p=>p.id.includes("/panel/"))).toHaveLength(1);
    expect(node.group.userData.schedule).toMatchObject({panels:1,clamps:4,posts:2,bolts:8});
  } finally {scene.dispose()}
  expect(()=>resizeSpace(space,1.6,2.2,2.9)).toThrow();
  expect(()=>resizeSpace({...balcony,edges:["Left recess"]},4,3,3)).toThrow();
});

test("P2 brushed and powder finishes retain independent, disposable microtexture", async () => {
  const {metalFinish}=await import("../components/design-studio/v2/materials");
  const brushed=metalFinish("Steel","#dadada","#ffffff",5);
  const powder=metalFinish("Aluminium","#494d50","#ffffff",3,true);
  const polished=metalFinish("Steel","#dadada","#ffffff",4);
  expect(brushed.anisotropy).toBeGreaterThan(0);
  expect(brushed.roughnessMap.repeat.x).toBeLessThan(brushed.roughnessMap.repeat.y);
  expect(powder.metalness).toBeLessThan(.1);
  expect(powder.roughness).toBeGreaterThan(brushed.roughness);
  expect(polished.roughness).toBeLessThan(brushed.roughness);
  expect(polished.roughnessMap).toBeNull();
  let disposed=0;
  brushed.roughnessMap.addEventListener("dispose",()=>disposed++);
  brushed.dispose();
  expect(disposed).toBe(1);
  powder.dispose();
  polished.dispose();
});

test("P2 finish response preserves substrate and grain differences",async()=>{
  const {wallFinish,backsplashFinishes}=await import("../lib/product-assets/materials");
  const samples=[wallFinish,cabinetFinishes.oak,worktopFinishes.marble,backsplashFinishes.ceramic].map(asset=>{
    const mat=new MeshPhysicalMaterial();
    finishResponse(mat,asset,1);
    return mat;
  });
  const [wall,oak,stone,tile]=samples;
  expect(wall.roughness).toBeGreaterThan(oak.roughness);
  expect(oak.roughness).toBeGreaterThan(stone.roughness);
  expect(tile.clearcoat).toBeGreaterThan(oak.clearcoat);
  expect(oak.normalScale.x).toBeGreaterThan(stone.normalScale.x);
  samples.forEach(m=>m.dispose());
});

test("all Studio lighting presets preserve window direction and photo lighting", async () => {
  const { DirectionalLight, HemisphereLight } = await import("three");
  const { daylightRig } = await import("../components/design-studio/v2/lighting");
  const { applyDaylight, sunDirection } = await import("../components/design-studio/v2/daylight");
  const { lightingPresets } = await import("../components/design-studio/v2/light-presets");
  const bedroom = startingProject("Bedroom").space;
  const rig = daylightRig(bedroom);
  expect(sunDirection(rig,4).x).toBeLessThan(0);
  expect(sunDirection(rig,4).z * sunDirection(rig,3).z).toBeLessThan(0);
  expect(sunDirection(rig,3).y).toBeLessThan(sunDirection(rig,0).y);
  const scene = new Scene(), sun = new DirectionalLight(), fill = new HemisphereLight();
  scene.add(sun,fill);
  const lights = architecturalLight(scene, bedroom.room, false, true);
  const original = rig.direction.clone();
  for (const [i, preset] of lightingPresets.entries()) {
    lights(i);
    applyDaylight(scene,sun,fill,rig,5,i);
    expect(sun.intensity===0).toBe(preset.label==="Evening");
    expect(rig.direction.equals(original)).toBe(true);
    scene.traverse(o=>{ if(o.isLight) expect(Number.isFinite(o.intensity)).toBe(true) });
    const owned=[];
    const photo=prepare(scene,"photos",preset.key,owned,bedroom.room);
    expect(photo.getObjectByName("Window sky").color.equals(scene.getObjectByName("Window sky").color)).toBe(true);
    expect(photo.environmentIntensity).toBeCloseTo(preset.panorama*.4);
    owned.forEach(r=>r.dispose());
  }
  bedroom.room.parts=bedroom.room.parts.filter(p=>p.kind!=="window");
  applyDaylight(scene,sun,fill,daylightRig(bedroom),5,4);
  expect(sun.intensity).toBe(0);
});

test("exterior skies are replaced cleanly and balcony lamps follow the soffit",async()=>{
  const { DirectionalLight, HemisphereLight }=await import("three");
  const { daylightRig }=await import("../components/design-studio/v2/lighting");
  const { applyDaylight }=await import("../components/design-studio/v2/daylight");
  const env=buildEnvironment(balcony,()=>{});
  const scene=new Scene(), sun=new DirectionalLight(), fill=new HemisphereLight();
  const rig=daylightRig(balcony);
  try{
    const lamps=env.root.getObjectsByProperty("name","Balcony downlight");
    expect(lamps).toHaveLength(2);
    env.light(0);
    expect(lamps[0].intensity).toBe(0);
    env.light(2);
    expect(lamps[0].intensity).toBeGreaterThan(0);
    expect(lamps[0].position.y).toBeLessThan(balcony.room.height);
    applyDaylight(scene,sun,fill,rig,5,0);
    const sky=scene.background;
    let disposed=false;
    sky.addEventListener("dispose",()=>disposed=true);
    applyDaylight(scene,sun,fill,rig,5,2);
    expect(disposed).toBe(true);
    const zenith = (sky.image.height-1)*sky.image.width*4;
    expect(scene.background.image.data[zenith]).toBeLessThan(sky.image.data[zenith]);
  }finally{env.dispose();scene.background?.dispose()}
});

test("nested kitchen glazing dims at dusk without changing the daytime material",async()=>{
  const { lightGlazing }=await import("../components/design-studio/v2/daylight");
  const kitchen=buildKitchen("island",undefined,undefined,true);
  try {
    const pane=kitchen.root.getObjectByName("Exposed window glazing");
    lightGlazing(kitchen.root,"Kitchen",0);
    const day=pane.material.color.clone();
    lightGlazing(kitchen.root,"Kitchen",2);
    expect(pane.material.color.r).toBeLessThan(day.r*.1);
    expect(pane.material.color.b).toBeGreaterThan(pane.material.color.r);
    expect(kitchen.root.getObjectByName("Window highlight spill").visible).toBe(false);
    lightGlazing(kitchen.root,"Kitchen",0);
    expect(pane.material.color.equals(day)).toBe(true);
  } finally { kitchen.dispose(); }
});

test("P4 marks blocked doorways, overlapping cabinets and unsupported fixtures",async()=>{
  const space=structuredClone(balcony);
  expect(inspectLayout(space)).toEqual([]);
  space.doors=[{x:0,z:1.05,width:.85,depth:.1,height:2}];
  expect(edgeConflicts(space).map(r=>r.edge)).toEqual(["Front"]);
  space.room.parts.push(
    {kind:"cabinet",width:.5,depth:.6,height:.8,x:0,z:-.75,y:0},
    {kind:"fixture",width:.3,depth:.3,height:.5,x:0,z:.89,y:.12},
    {kind:"appliance",width:.3,depth:.3,height:.5,x:1,z:0,y:.01});
  const warnings=inspectLayout(space).join(" ");
  expect(warnings).toContain("overlaps wall");
  expect(warnings).toContain("120 mm");
  expect(warnings).toContain("obstructs doorway");
  const aligned=alignFloor(space);
  expect(aligned.adjusted).toEqual([6]);
  expect(aligned.space.room.parts[5].y).toBe(0);
  expect(space.room.parts[5].y).toBe(.01);
  expect(alignFloor(aligned.space).adjusted).toEqual([]);
  space.room.parts.splice(3);
  const resized=resizeSpace(space,6,3,3);
  expect(resized.doors[0].width).toBeCloseTo(.85*6/4.8);
  expect(decode(JSON.stringify(fromSpace(resized))).space.doors).toEqual(resized.doors);
});

test("P4 inspects real batched geometry, mounts and glass across all profiles",async()=>{
  const scene=new Scene(),node={},picks=[];
  const product=catalog(balcony)[0];
  const nodes=new Map([[product.id,node]]);
  for(const style of [0,1,2,3,4])for(const mount of [0,1]){
    node.choice=[style,1,"#ffffff",mount,100,65,30];
    replaceRailing(scene,balcony.room,node,picks,product.id,node.choice);
    expect(inspectMeshes([product],nodes,balcony)).toEqual([]);
    node.group.position.z+=.2;
    expect(inspectMeshes([product],nodes,balcony).join(" ")).toContain("misaligned");
    node.group.position.z-=.2;
    if(style===3){
      const glass=node.meshes.find(m=>m.material===node.glass);
      glass.geometry.translate(.04,0,0);
      expect(inspectMeshes([product],nodes,balcony).join(" ")).toContain("intersecting");
      node.meshes=node.meshes.filter(m=>m!==glass);
      expect(inspectMeshes([product],nodes,balcony).join(" ")).toContain("missing");
      node.meshes.push(glass);
    }
  }
  node.meshes.forEach(mesh=>mesh.geometry.dispose());
  [node.mat,node.glass,...node.trim].forEach(m=>m.dispose());
});

test("P4 six review cameras and pixel checks distinguish blank, dark and clipped views",async()=>{
  const box=new Box3(new Vector3(-1,0,1),new Vector3(1,1.1,1.1));
  const cameras=reviewViews.map(v=>reviewCamera(v,balcony,box));
  expect(new Set(cameras.map(c=>c.position.toArray().join())).size).toBe(6);
  expect(cameras[1].isOrthographicCamera).toBe(true);
  const pixels=(values)=>new Uint8Array(values.flatMap(v=>[v,v,v,255]));
  expect(inspectPixels(pixels([50,50]))).toContain("detail");
  expect(inspectPixels(pixels([255,255,255,90]))).toContain("highlights");
  expect(inspectPixels(pixels([2,4,8,110]))).toContain("shadow");
  expect(inspectPixels(pixels([10,80,130,175]))).toBe("");
});

test("P5 reveal uses the measured room and returns to the live lens without changing any source mesh",()=>{
  const space=structuredClone(balcony);
  space.room.left={width:.6,depth:.6};
  const kitchen=buildPhotoKitchen(space.room,true);
  const env=buildEnvironment(space,()=>{});
  const {nodes,picks}=bindSpace(kitchen,space);
  const rail=nodes.get("railFront");
  replaceRailing(kitchen.root,space.room,rail,picks,"railFront",[3,1,"#ffffff",0,100,65,30]);
  const source=rail.meshes[0],mat=source.material,position=rail.group.position.clone();
  let disposed=false;
  source.geometry.addEventListener("dispose",()=>disposed=true);
  const model=createReveal(kitchen.root,env,space.room);
  try{
    expect(model.parts.filter(p=>p.phase===0)).toHaveLength(2);
    const target=new Vector3(0,1.1,0);
    for(const aspect of [320/800,360/800,480/800,481/800,1024/800,1025/800,1440/960]){
      const camera=new PerspectiveCamera(52,aspect,.025,70);
      camera.position.set(0,2.2,4.6);
      camera.lookAt(target);
      const railPart=model.parts.find(p=>p.mesh.geometry===source.geometry);
      expect(model.update(0,camera,target)).toBe(0);
      expect(railPart.mesh.visible).toBe(false);
      expect(model.camera.position.y).toBeGreaterThan(2);
      for(const point of [new Vector3(-2.4,0,-1.1),new Vector3(2.4,0,1.1)]){
        point.project(model.camera);
        expect(Math.max(Math.abs(point.x),Math.abs(point.y))).toBeLessThan(1);
      }
      model.update(5900,camera,target);
      expect(railPart.mesh.visible).toBe(true);
      expect(railPart.mesh.matrix.equals(source.matrixWorld)).toBe(true);
      expect(model.update(6850,camera,target)).toBeGreaterThan(0);
      expect(model.update(revealDuration,camera,target)).toBe(1);
      expect(model.camera.position.distanceTo(camera.position)).toBeLessThan(1e-6);
      expect(model.camera.quaternion.angleTo(camera.quaternion)).toBeLessThan(1e-6);
    }
  }finally{
    model.dispose();
    expect(disposed).toBe(false);
    expect(source.material).toBe(mat);
    expect(rail.group.position.equals(position)).toBe(true);
    env.dispose();
    kitchen.dispose();
  }
});

test("P5 timeline builds the kitchen from plan to finishes and can be replayed",()=>{
  const kitchen=buildKitchen("island",undefined,undefined,true);
  const env=buildEnvironment(undefined,()=>{});
  const camera=new PerspectiveCamera(52,1.5,.025,70);
  camera.position.set(2.8,1.27,4.52);
  const target=new Vector3(-.33,1.27,-.4);
  try{
    for(let i=0;i<2;i++){
      const model=createReveal(kitchen.root,env);
      let visible=0;
      const stages=new Set();
      for(const time of [0,2000,3100,4530,5850,6800,8400]){
        stages.add(revealPhase(time));
        model.update(time,camera,target);
        const count=model.parts.filter(p=>p.mesh.visible).length;
        expect(count).toBeGreaterThanOrEqual(visible);
        visible=count;
      }
      expect(stages.size).toBe(7);
      expect(visible).toBe(model.parts.length);
      model.dispose();
    }
  }finally{env.dispose();kitchen.dispose()}
});

test("P6 guided apartment crosses the door and cuts around blocked travel",()=>{
 const env=buildEnvironment(undefined,()=>{});
 try{
 const rail={id:"railFront",name:"Railing",node:{meshes:[]},box:new Box3(new Vector3(-3,0,7.35),new Vector3(5,1.1,7.45))};
 const route=planTour(undefined,env.obstacles,[rail],"floor",false);
 expect(route.slice(0,3).map(s=>s.label)).toEqual(["Living area","Sliding door","Terrace"]);
 expect(route[2].cut).toBe(false);
 expect(route.at(-1).eye.z).toBeGreaterThan(4.95);
 const blocked=planTour(undefined,[{x:0,z:4.7,width:2,depth:.1,height:.6}],[rail],"floor",false);
 expect(blocked.find(s=>s.label==="Terrace").cut).toBe(true);
 }finally{env.dispose()}
});

test("P6 selected railing close-ups stay inside a stepped balcony across viewport boundaries",()=>{
 const space=structuredClone(balcony);
 space.room.left={width:.6,depth:.6};
 const kitchen=buildPhotoKitchen(space.room,true);
 const env=buildEnvironment(space,()=>{});
 try{
 const {nodes,picks}=bindSpace(kitchen,space);
 const node=nodes.get("railFront");
 replaceRailing(kitchen.root,space.room,node,picks,"railFront",[3,1,"#ffffff",0,100,65,30]);
 kitchen.root.updateMatrixWorld(true);
 const rail={id:"railFront",name:"Railing",node,box:new Box3().setFromObject(node.group)};
 const shots=planTour(space.room,env.obstacles,[rail],"railFront",true);
 expect(shots.map(s=>s.label)).toEqual(["Railing","Glass edge","Mounting detail","Wide view"]);
 for(const width of [320,480,481,1024,1025,1440]){
 const camera=new PerspectiveCamera(52,width/800,.025,70);
 for(let ms=0;ms<shots.length*shotTime;ms+=90){
 poseTour(camera,shots,ms);
 if(!walkable(camera.position.x,camera.position.z,space.room,env.obstacles))throw Error("Blocked at "+ms);
 }
 for(const [i,s] of shots.entries()){
 poseTour(camera,shots,(i+.96)*shotTime);
 expect(s.target.clone().project(camera).length()).toBeLessThan(1);
 }
 }
 }finally{env.dispose();kitchen.dispose()}
});

import { proposal } from "../components/design-studio/v2/proposal";
test("P8 proposal escapes labels and keeps supplier references out of both customer links",()=>{
 const project=initial();
 project.name="A <script>alert(1)</script>";
 project.supplier={[products[0].id]:{label:"Oak & ash",reference:"private-id"}};
 const html=proposal(project,reviewViews.map(view=>({view,src:"data:image/jpeg;base64,AA",warning:""})),"before",true,"https://example.org");
 expect(html).not.toContain("<script>");
 expect(html).not.toContain("private-id");
 expect(html).toContain("Oak &amp; ash");
 expect(html.match(/<figure>/g)).toHaveLength(7);
 expect(html).toContain("?tour=guided#");
 const links=[...html.matchAll(/href="([^"]+)"/g)];
 expect(links).toHaveLength(2);
 for(const [,href] of links)expect(decode(decodeURIComponent(new URL(href).hash.slice(1))).items).toEqual(project.items);
});
