import * as T from "three";
import { lightingPresets } from "./light-presets";

// Mirror only the direction parallel to the opening. Moving the light to
// the opposite side of the wall would put morning sun inside the building.
export function sunDirection(rig, level) {
  const preset = lightingPresets[level];
  const direction = rig.direction.clone();
  if (Math.abs(direction.x) > Math.abs(direction.z))
    direction.z *= preset.sweep;
  else direction.x *= preset.sweep;
  direction.y *= preset.altitude;
  return direction.normalize();
}

// A low-frequency, linear equirectangular sky for the exterior horizon and
// reflection probe. The directional light provides the actual sun shadow.
function outdoorSky(preset, direction) {
  const w = 256,
    h = 128;
  const data = new Uint8Array(w * h * 4);
  const horizon = new T.Color(preset.horizon);
  const zenith = new T.Color(preset.zenith);
  const ground = new T.Color(preset.ground).multiplyScalar(0.18);
  const sun = new T.Color(preset.sun);
  const pixel = new T.Color();
  for (let row = 0; row < h; row++) {
    const angle = ((row + 0.5) / h - 0.5) * Math.PI;
    const y = Math.sin(angle),
      radius = Math.cos(angle);
    const band = horizon
      .clone()
      .lerp(y < 0 ? ground : zenith, Math.pow(Math.abs(y), 0.6));
    for (let col = 0; col < w; col++) {
      const phi = ((col + 0.5) / w - 0.5) * Math.PI * 2;
      const dot =
        radius * (direction.x * Math.cos(phi) + direction.z * Math.sin(phi)) +
        direction.y * y;
      const haze = preset.power * Math.pow(Math.max(0, dot), 16);
      pixel.copy(band).lerp(sun, haze * 0.52);
      const i = 4 * (row * w + col);
      data[i] = Math.round(255 * pixel.r);
      data[i + 1] = Math.round(255 * pixel.g);
      data[i + 2] = Math.round(255 * pixel.b);
      data[i + 3] = 255;
    }
  }
  const sky = new T.DataTexture(data, w, h);
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.magFilter = sky.minFilter = T.LinearFilter;
  sky.needsUpdate = true;
  return sky;
}

export function applyDaylight(scene, sun, ambient, rig, reach, level) {
  const preset = lightingPresets[level];
  const direction = sunDirection(rig, level);
  const windowed = !rig.outdoor && rig.measured && rig.power > 0;
  sun.position.copy(direction).multiplyScalar(reach * 2);
  sun.color.set(preset.sun);
  sun.intensity =
    rig.power * preset.power * (windowed && level === 0 ? 0.82 : 1);
  sun.shadow.radius = preset.softness;
  ambient.color.set(preset.sky);
  ambient.groundColor.set(preset.ground);
  ambient.intensity = windowed && level === 0 ? 0.14 : preset.ambient;
  scene.environmentIntensity = preset.reflection * (rig.outdoor ? 0.78 : 1);
  scene.userData.panoramaIntensity = preset.panorama * (rig.outdoor ? 0.64 : 1);
  if (rig.outdoor) {
    scene.background?.dispose?.();
    scene.background = outdoorSky(preset, direction);
  } else scene.background = new T.Color(preset.horizon);
}

// The sample kitchen nests the window in a cutaway group. Imported spaces
// attach their glazing directly to the room. Both use diffusing panes.
export function lightGlazing(root, type, level) {
  const preset = lightingPresets[level];
  const colour = new T.Color(preset.sky)
    .lerp(new T.Color(preset.horizon), .5)
    .multiplyScalar(preset.window * (type === "Living room" ? .65 : 1));
  root.traverse((pane) => {
    if (pane.name === "Window highlight spill") pane.visible = level !== 2;
    if (pane.name !== "window" && pane.name !== "Exposed window glazing") return;
    if (pane.material.isMeshBasicMaterial) pane.material.color.copy(colour);
  });
}
