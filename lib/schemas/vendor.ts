import { z } from "zod";

export const vendorSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required").max(120),
  contactName: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(300).optional(),
  email: z.string().trim().email().or(z.literal("")).optional(),
  website: z.string().trim().max(300).optional(),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(120).optional(),
  state: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  businessCategory: z.string().trim().max(120).optional(),
  brandColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #ffffff"),
});

export type VendorInput = z.infer<typeof vendorSchema>;

export function vendorProfileColumns(input: VendorInput) {
  return {
    business_name: input.businessName,
    contact_name: input.contactName || null,
    phone: input.phone || null,
    email: input.email || null,
    website: input.website || null,
    address: input.address || null,
    brand_color: input.brandColor,
    ...(input.city !== undefined && { city: input.city || null }),
    ...(input.state !== undefined && { state: input.state || null }),
    ...(input.country !== undefined && { country: input.country || null }),
    ...(input.businessCategory !== undefined && { business_category: input.businessCategory || null }),
  };
}
