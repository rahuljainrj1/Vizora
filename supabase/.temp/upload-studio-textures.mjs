// Uploads the studio test textures from public/materials to the private "product-images" bucket.
// Run from the repo root:
//   node --env-file=.env.local upload-studio-textures.mjs
// Needs (Node 20.6+):
//   SUPABASE_URL=https://behsiisljgkguvfwsebw.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY=...   (secret: keep it local, never commit it or paste it into chat)

import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const vendorId = "16e80232-836f-461b-af66-37362c1479eb";
const bucket = "product-images";
const files = {
  oak_veneer_01: ["albedo", "normal", "roughness", "ao"],
  Marble012: ["albedo", "normal", "roughness"],
  Marble021: ["albedo", "normal", "roughness"],
  Tiles010: ["albedo", "normal", "roughness", "ao"],
  Tiles036: ["albedo", "normal", "roughness"],
  Plaster001: ["albedo", "normal", "roughness"],
};

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example in .env.local).");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
let failed = 0;

for (const [folder, maps] of Object.entries(files)) {
  for (const map of maps) {
    const local = path.join("public", "materials", folder, `${map}.jpg`);
    const remote = `${vendorId}/studio-test/${folder}/${map}.jpg`;
    try {
      const body = await readFile(local);
      const { error } = await supabase.storage.from(bucket).upload(remote, body, {
        contentType: "image/jpeg",
        upsert: true,
      });
      if (error) throw error;
      console.log("uploaded", remote);
    } catch (error) {
      failed++;
      console.error("FAILED  ", local, "->", error.message ?? error);
    }
  }
}

console.log(failed ? `${failed} file(s) failed.` : "All 20 files uploaded.");
process.exit(failed ? 1 : 0);