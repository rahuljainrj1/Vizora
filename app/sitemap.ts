import type { MetadataRoute } from "next";
import { getMarketingOrigin } from "@/lib/marketing-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getMarketingOrigin();
  return origin ? [{ url: `${origin}/` }, { url: `${origin}/demo/selection` }] : [];
}
