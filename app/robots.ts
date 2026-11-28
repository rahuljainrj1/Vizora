import type { MetadataRoute } from "next";
import { getMarketingOrigin } from "@/lib/marketing-url";

export default function robots(): MetadataRoute.Robots {
  const origin = getMarketingOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
    sitemap: origin ? `${origin}/sitemap.xml` : undefined,
  };
}
