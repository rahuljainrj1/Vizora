# Render photo proposal

Add a desktop-only **Render photo** action that snapshots the current camera, room, lighting and resolved finish maps, then progressively renders one still at 1600 px wide. Keep the interactive preview available while the still converges. Present progress and Cancel, then offer PNG export. Start with a sample cap and a time limit so users can export the best sample available. Free the scene snapshot, BVH, texture arrays and render targets on cancel, export or unmount.

Evaluate the WebGL 2 path in [three-gpu-pathtracer v0.0.24](https://github.com/gkjohnson/three-gpu-pathtracer/tree/v0.0.24). Pin compatible versions of the tracer and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) after checking against Vizora's Three.js version. Use a finite emitter outside the modeled window to get penumbrae and real bounced light. Replace preview-only contact shadow meshes and shader-only surface effects with equivalents the tracer can sample. Compare tone mapping and catalogue albedo against the interactive preview with the same neutral target.

## Bundle and GPU targets

- Keep the incremental studio startup transfer at **0 kB**. Import the tracer and BVH only when the action is invoked. Use **250 kB gzip** as a budget for the first-use JavaScript increment, including any BVH worker code. Reuse the app's Three.js copy, audit any optional atlas dependency, and measure actual production chunks and worker transfers before shipping. The budget is a target.
- Require hardware-accelerated WebGL 2, renderable float targets and enough texture layers, texture dimensions and GPU memory for the selected finish maps. Gate on actual capabilities and successful target and atlas allocations. Start performance qualification on Apple Silicon and a Windows GPU with at least 4 GB of VRAM, then tune a sample cap using measured convergence on both. A single 1600 × 1194 RGBA32F accumulation buffer takes about 29 MiB before BVH and texture allocations.
- Document measured startup transfer, peak allocation, time to usable still and cancellation latency before enabling this mode. Prefer the current preview if capability checks or rendering fail.
