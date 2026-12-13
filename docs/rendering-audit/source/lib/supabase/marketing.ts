import { requireVendor, VendorAccessError } from "./auth";

export async function getMarketingAction() {
  const signedIn = await requireVendor().then(
    () => true,
    (error: unknown) => {
      if (error instanceof VendorAccessError) return false;
      throw error;
    },
  );

  return signedIn
    ? { signedIn, href: "/dashboard", label: "Go to Dashboard" }
    : { signedIn, href: "/login?mode=signup", label: "Start free" };
}
