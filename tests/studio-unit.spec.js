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
  project.items[0][0] = 4;
  expect(() => decode(JSON.stringify(project))).toThrow();
});

test("Studio 2.0 frames the cabinet bank across responsive boundaries", () => {
  for (const width of [360, 480, 481, 1024, 1025, 1440]) {
    const aspect = width < 1025 ? width / 310 : (width - 256 - 464) / 610;
    const { eye, target, span } = cameraPose("Overview", aspect);
    expect(span * aspect).toBeGreaterThanOrEqual(6.6);
    const widthAtTarget = 2 * eye.distanceTo(target) * Math.tan(26 * Math.PI / 180) * aspect;
    expect(widthAtTarget).toBeGreaterThan(6);
    const plan = cameraPose("Plan", aspect);
    expect(plan.eye.y).toBeGreaterThan(2.81);
  }
});
