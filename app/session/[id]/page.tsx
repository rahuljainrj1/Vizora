import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollaborativeSessionView } from "@/components/session/collaborative-session-view";
import { ReadonlyCatalog } from "@/components/session/readonly-catalog";
import { VendorAccessError } from "@/lib/supabase/auth";
import { getCollaborativeSessionBundle, getSessionBundle } from "@/lib/supabase/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Showroom selection | Vizora",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SessionPage({ params }: PageProps<"/session/[id]">) {
  const { id } = await params;
  const collaborative = await getCollaborativeSessionBundle(id);
  if (collaborative) return <CollaborativeSessionView bundle={collaborative} />;

  let bundle;
  try {
    bundle = await getSessionBundle(id);
  } catch (error) {
    if (error instanceof VendorAccessError && error.status === 404) notFound();
    throw error;
  }
  return <ReadonlyCatalog bundle={bundle} />;
}
