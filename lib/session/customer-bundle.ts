import { notFound } from "next/navigation";
import { cache } from "react";
import { VendorAccessError } from "@/lib/supabase/auth";
import { getCollaborativeSessionBundle, getSessionBundle } from "@/lib/supabase/data";

export const getCustomerSessionBundle = cache(async (id: string) => {
  const collaborative = await getCollaborativeSessionBundle(id,true);
  if (collaborative) return { kind: "collaborative" as const, bundle: collaborative };

  try {
    return { kind: "readonly" as const, bundle: await getSessionBundle(id) };
  } catch (error) {
    if (error instanceof VendorAccessError && error.status === 404) notFound();
    throw error;
  }
});
