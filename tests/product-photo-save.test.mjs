import test from "node:test";
import assert from "node:assert/strict";
import { saveWithPhotos } from "../lib/product-photo-save.ts";
import { prepareProductPhoto } from "../lib/image-compression.ts";

const product = { id: "oak" };

test("storage starts before product creation finishes and only attaches after commit", async () => {
  const events = [];
  const { promise, resolve } = Promise.withResolvers();
  const result = saveWithPhotos(async () => {
    events.push("creating");
    await promise;
    events.push("created");
    return product;
  }, async () => {
    events.push("uploading");
    return { attach: async () => events.push("attached"), discard: assert.fail };
  });
  assert.deepEqual(events, ["creating", "uploading"]);
  resolve();
  assert.deepEqual(await result, { product, photosSaved: true });
  assert.deepEqual(events, ["creating", "uploading", "created", "attached"]);
});

test("a rejected product discards its staged batch", async () => {
  let discarded = 0;
  await assert.rejects(saveWithPhotos(async () => { throw Error("duplicate SKU"); },
    async () => ({ discard: async () => { discarded++; }, attach: assert.fail })), /duplicate SKU/);
  assert.equal(discarded, 1);
});

for (const stage of ["upload", "attach"]) {
  test(stage + " failure returns the committed product for a retry", async () => {
    const result = await saveWithPhotos(async () => product, async () => {
      if (stage === "upload") throw Error("storage unavailable");
      return { attach: async () => { throw Error("insert failed"); }, discard: assert.fail };
    });
    assert.deepEqual(result, { product, photosSaved: false });
  });
}

test("choosing and saving a file reuse preparation, and a failed decode can retry", async () => {
  const file = new File(["oak"], "oak.jpg", { type: "image/jpeg" });
  const first = prepareProductPhoto(file);
  assert.equal(first, prepareProductPhoto(file));
  // Node has no browser Image decoder.
  await assert.rejects(first, /Image is not defined/);
  const retry = prepareProductPhoto(file);
  assert.notEqual(retry, first);
  await assert.rejects(retry);
});
