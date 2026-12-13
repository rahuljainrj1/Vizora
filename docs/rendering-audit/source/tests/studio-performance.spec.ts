import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    studioFrameTimes: number[];
    studioMeasuring: boolean;
  }
}

for (const profile of [
  { name: "desktop", viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
  { name: "tablet emulation", viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
]) {
  test(`measures the default kitchen during orbit on ${profile.name}`, async ({ browser }, info) => {
    const context = await browser.newContext({
      baseURL: info.project.use.baseURL,
      viewport: profile.viewport,
      deviceScaleFactor: profile.deviceScaleFactor,
      isMobile: profile.isMobile,
      hasTouch: profile.hasTouch,
    });
    const page = await context.newPage();
    let rendererBundleReadyMs: number | undefined;
    let canvasReadyMs: number | undefined;
    try {
      await page.addInitScript(() => {
        const requestFrame = window.requestAnimationFrame.bind(window);
        window.studioFrameTimes = [];
        window.requestAnimationFrame = (callback) => requestFrame((time) => {
          if (window.studioMeasuring && callback.name === "render") window.studioFrameTimes.push(time);
          callback(time);
        });
      });
      // The fixture runs on Next's Webpack dev server, which compiles this lazy chunk on demand.
      // Track that phase separately so the canvas readiness assertion measures renderer startup.
      const [compiled] = await Promise.all([
        page.waitForResponse((response) => {
          const path = new URL(response.url()).pathname;
          return path.startsWith("/_next/static/") && path.includes("kitchen-viewport") && path.endsWith(".js");
        }),
        page.goto("/studio-test", { waitUntil: "domcontentloaded" }),
      ]);
      expect(compiled.ok(), "The development renderer bundle must compile successfully").toBe(true);
      expect(await compiled.finished(), "The development renderer bundle must finish downloading").toBeNull();
      rendererBundleReadyMs = await page.evaluate(() => performance.now());
      const canvas = page.getByRole("img", { name: "Interactive 3D kitchen" });
      await expect(canvas).toHaveAttribute("data-render-state", "ready");
      canvasReadyMs = await page.evaluate(() => performance.now());
      const bounds = await canvas.boundingBox();
      if (!bounds) throw new Error("No rendered kitchen viewport");
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      const touch = profile.hasTouch ? await context.newCDPSession(page) : null;
      if (touch) await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      else {
        await page.mouse.move(x, y);
        await page.mouse.down();
      }
      await page.evaluate(() => { window.studioMeasuring = true; });
      for (let frame = 0; frame < 160; frame++) {
        const offset = Math.sin(frame / 8) * Math.min(bounds.width * 0.13, 100);
        if (touch) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + offset, y }] });
        else await page.mouse.move(x + offset, y);
      }
      const metrics = await canvas.evaluate((element) => {
        window.studioMeasuring = false;
        const canvas = element as HTMLCanvasElement;
        const gl = canvas.getContext("webgl2")!;
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        const frameTimes = window.studioFrameTimes;
        const intervals = frameTimes.slice(1).map((time, i) => time - frameTimes[i]);
        const sorted = intervals.toSorted((a, b) => a - b);
        return {
          gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) as string : "Unavailable",
          frames: frameTimes.length,
          seconds: ((frameTimes.at(-1) ?? 0) - (frameTimes[0] ?? 0)) / 1000,
          medianMs: sorted[Math.floor(sorted.length / 2)],
          p95Ms: sorted[Math.floor(sorted.length * 0.95)],
          canvas: [canvas.width, canvas.height],
        };
      });
      if (touch) await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      else await page.mouse.up();
      expect(metrics.frames).toBeGreaterThan(20);
      const result = { profile: profile.name, ...metrics, renderedFps: (metrics.frames - 1) / metrics.seconds };
      console.log(JSON.stringify(result));
      await info.attach("orbit-metrics", { body: JSON.stringify(result, null, 2), contentType: "application/json" });
    } finally {
      try {
        const timing = await page.evaluate(() => {
          const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
          const resources = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
            .map((resource) => ({
              path: new URL(resource.name).pathname,
              startMs: Math.round(resource.startTime),
              endMs: Math.round(resource.responseEnd),
              bytes: resource.transferSize,
            }));
          return {
            documentResponseMs: navigation?.responseStart,
            documentReadyMs: navigation?.domContentLoadedEventEnd,
            canvasState: document.querySelector("canvas")?.dataset.renderState,
            assets: resources.filter(({ path }) => /\/(materials|environments)\//.test(path)),
            scripts: resources.filter(({ path }) => path.startsWith("/_next/static/") && path.endsWith(".js")),
          };
        });
        await info.attach("canvas-startup", {
          body: JSON.stringify({ ...timing, rendererBundleReadyMs, canvasReadyMs }, null, 2),
          contentType: "application/json",
        });
        console.log(JSON.stringify({
          profile: profile.name,
          rendererBundleReadyMs,
          canvasReadyMs,
          rendererStartupMs: canvasReadyMs !== undefined && rendererBundleReadyMs !== undefined
            ? Math.max(0, canvasReadyMs - rendererBundleReadyMs) : undefined,
          canvasState: timing.canvasState,
          documentResponseMs: timing.documentResponseMs,
          assets: timing.assets.length,
          lastAssetEndMs: Math.max(0, ...timing.assets.map(({ endMs }) => endMs)),
        }));
      } catch (error) {
        console.warn("Canvas startup diagnostics were unavailable:", error instanceof Error ? error.message : String(error));
      } finally {
        await context.close();
      }
    }
  });
}
