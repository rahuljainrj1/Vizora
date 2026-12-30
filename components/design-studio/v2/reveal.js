import * as T from "three";

export const revealDuration = 9000;
const smooth = T.MathUtils.smootherstep;
const paper = 0xe9e5dc;

export function revealPhase(ms) {
  if (ms < 1150) return "Layout";
  if (ms < 2650) return "Floor & walls";
  if (ms < 3700) return "Openings";
  if (ms < 5200) return "Fittings";
  if (ms < 6300) return "Details";
  if (ms < 7590) return "Materials & light";
  return "Finished space";
}

// Start with the plan directly above the slab. The last section of the
// camera move is inside the finished scene, in the original viewing direction.
export function poseReveal(camera, destination, target, room, ms) {
  const width = room?.width ?? 9.2,
    depth = room?.depth ?? 10;
  const span = Math.max(width / camera.aspect, depth);
  const rise = (span * 0.61) / Math.tan(T.MathUtils.degToRad(camera.fov / 2));
  const arc = smooth(ms, 700, 6600);
  const azimuth = 0.38 * Math.sin(Math.PI * arc);
  const distance = destination.position.distanceTo(target);
  const delta = destination.position.clone().sub(target);
  const pitch = T.MathUtils.lerp(
    1.569,
    Math.asin(T.MathUtils.clamp(delta.y / distance, -1, 1)),
    arc,
  );
  const angle = Math.atan2(delta.x, delta.z) * arc + azimuth;
  const center = new T.Vector3(room ? 0 : 1.45, 0, room ? 0 : 2.65).lerp(
    target,
    arc,
  );
  const radius =
    T.MathUtils.lerp(rise, distance * 1.075, arc) -
    distance * 0.075 * smooth(ms, 6800, revealDuration);
  camera.position
    .setFromSphericalCoords(radius, Math.PI / 2 - pitch, angle)
    .add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
}

function phaseFor(mesh, decor) {
  const name = mesh.name;
  if (
    mesh.userData.product === "floor" ||
    /Foundation floor|Room floor/.test(name)
  )
    return 0;
  if (/window|glazing|jamb|mullion|sill/i.test(name)) return 2;
  if (
    /wall|skirting|plaster|return/i.test(name) &&
    !mesh.userData.product?.startsWith("upper")
  )
    return 1;
  if (mesh.userData.product?.startsWith("rail"))
    return /glass|seal|hardware/i.test(name) ? 4 : 3;
  if (decor || /handle|tap|faucet|pendant|stool|dish|vase|cup|hob/i.test(name))
    return 4;
  return 3;
}

function planLines(rectangles) {
  const points = [];
  for (const { min, max } of rectangles) {
    for (const x of [min.x, max.x])
      points.push(x, 0.009, min.z, x, 0.009, max.z);
    for (const z of [min.z, max.z])
      points.push(min.x, 0.009, z, max.x, 0.009, z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  return new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ color: 0x66533e, transparent: true }),
  );
}

// Borrow the GPU buffers of the model, never its transforms or materials.
// A separate scene lets late textures and furnishings finish loading normally.
export function createReveal(kitchen, environment, room) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.025, 180);
  const sun = new T.DirectionalLight(0xfff3d9, 2.25);
  sun.position.set(-4, 8, 4);
  const range = Math.max(room?.width ?? 10, room?.depth ?? 10);
  sun.position.normalize().multiplyScalar(range * 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -range,
    right: range,
    top: range,
    bottom: -range,
    near: 0.1,
    far: range * 5,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.008;
  sun.shadow.radius = 3;
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xd8c8b3, 1.75));
  scene.background = new T.Color(paper);
  const sweep = { value: -1 };
  const clay = [0xe1d9ca, 0xfffaf0, 0xb8c6c8, 0xfaf7ef, 0xd0c4b5].map(
    (color) => {
      const material = new T.MeshLambertMaterial({ color, side: T.DoubleSide });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.finishSweep = sweep;
        shader.fragmentShader =
          "uniform float finishSweep;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `float across = vViewPosition.x / max(vViewPosition.z, 0.001);
         float edge = finishSweep + across;
         if (edge>0.0) discard;
         outgoingLight += vec3(0.42,0.27,0.11)*smoothstep(-0.055,0.0,edge);
         #include <opaque_fragment>`,
          );
      };
      return material;
    },
  );
  const rectangles = [],
    parts = [];
  const width = room?.width ?? 9.2;
  const centerX = room ? 0 : 1.45;
  function collect(root, decor) {
    root.updateWorldMatrix(true, true);
    root.traverseVisible((source) => {
      if (
        !source.isMesh ||
        source.isInstancedMesh ||
        source.isSkinnedMesh ||
        source.material?.isShaderMaterial ||
        /ceiling|shadow|penumbra|spill|diffuser/i.test(source.name)
      )
        return;
      const geometry = source.geometry;
      if (!geometry.attributes.normal) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox.clone().applyMatrix4(source.matrixWorld);
      if (
        box.isEmpty() ||
        box.min.y >= (room?.height ?? 2.8) - 0.05 ||
        box.max.y < -0.14
      )
        return;
      const phase = phaseFor(source, decor);
      const size = box.getSize(new T.Vector3());
      if (phase !== 0 && Math.max(size.x, size.y, size.z) < 0.055) return;
      if (
        phase === 0 ||
        phase === 1 ||
        (!decor && box.min.y < 0.15 && size.x > 0.15 && size.z > 0.15)
      )
        rectangles.push(box);
      const mesh = new T.Mesh(geometry, clay[phase]);
      mesh.castShadow = phase > 0 && phase !== 2;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(source.matrixWorld);
      const x = (box.min.x + box.max.x) / 2;
      const order = T.MathUtils.clamp(0.5 + (x - centerX) / width, 0, 1);
      const start =
        [0, 1150, 2600, 3470, 4780][phase] +
        order * [0, 570, 350, 820, 580][phase];
      parts.push({
        mesh,
        phase,
        start,
        base: mesh.matrix.elements[13],
        lift: Math.min(2.1, 0.32 + size.y * 0.7),
      });
      scene.add(mesh);
    });
  }
  collect(kitchen, false);
  collect(environment.decor, true);
  const lines = planLines(rectangles);
  scene.add(lines);
  const grid = new T.GridHelper(
    Math.ceil(Math.max(width, room?.depth ?? 10) * 1.7),
    40,
    0xb2a28c,
    0xcfc6b7,
  );
  grid.position.set(centerX, -0.078, room ? 0 : 2.65);
  grid.material.transparent = true;
  scene.add(grid);
  const background = scene.background;
  return {
    scene,
    camera,
    parts,
    update(ms, destination, target) {
      camera.aspect = destination.aspect;
      camera.fov = T.MathUtils.lerp(
        48,
        destination.fov,
        smooth(ms, 1000, 6500),
      );
      camera.updateProjectionMatrix();
      poseReveal(camera, destination, target, room, ms);
      lines.material.opacity = 1 - smooth(ms, 1950, 3400);
      grid.material.opacity = 0.6 * (1 - smooth(ms, 3000, 5350));
      lines.visible = lines.material.opacity > 0;
      grid.visible = grid.material.opacity > 0;
      for (const { mesh, phase, start, base, lift } of parts) {
        mesh.visible = ms >= start;
        if (phase === 0 || !mesh.visible) continue;
        const fraction = T.MathUtils.clamp((ms - start) / 820, 0, 1);
        mesh.matrix.elements[13] = base + lift * (1 - fraction) ** 3;
        mesh.matrixWorldNeedsUpdate = true;
      }
      const progress = smooth(ms, 6240, 7570);
      sweep.value =
        (progress * 2 - 1) *
        Math.tan(T.MathUtils.degToRad(camera.fov / 2)) *
        camera.aspect *
        1.15;
      scene.background = progress === 0 ? background : null;
      return progress;
    },
    dispose() {
      for (const item of [grid, lines]) {
        item.geometry.dispose();
        item.material.dispose();
      }
      clay.forEach((m) => m.dispose());
      sun.shadow.dispose();
      scene.clear();
    },
  };
}
