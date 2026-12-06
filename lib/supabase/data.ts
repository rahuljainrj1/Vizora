import { selectionEventTypes } from "@/lib/schemas/session";
import { readAll } from "./read-all";
import { customerDecisionSchema, type CustomerDecision } from "@/lib/estimates/selection";
import { slugify } from "@/lib/utils";
import type {
  BootstrapData,
  Catalog,
  CatalogSession,
  Category,
  CollaborativeSessionBundle,
  CustomerSession,
  CustomerSessionSummary,
  Product,
  ProductImage,
  ProductOption,
  ProductWithImages,
  SessionActivityEvent,
  SessionEvent,
  SessionProduct,
  SessionBundle,
  Vendor,
} from "@/lib/types";
import type { CatalogInput } from "@/lib/schemas/catalog";
import type { ProductInput } from "@/lib/schemas/product";
import type {
  SessionCreateInput,
  SessionEventInput,
  SessionStatusInput,
} from "@/lib/schemas/session";
import type { VendorInput } from "@/lib/schemas/vendor";
import { VendorAccessError, vendorFields, type VendorContext } from "./auth";
import { getAppUrl, getSupabaseAdmin, signStorageObjects } from "./server";

type SupabaseAdmin = ReturnType<typeof getSupabaseAdmin>;

function asVendor(value: unknown) {
  return value as Vendor;
}

function asCategories(value: unknown) {
  return (value ?? []) as Category[];
}

function asProducts(value: unknown) {
  return (value ?? []) as Product[];
}

function asImages(value: unknown) {
  return (value ?? []) as ProductImage[];
}

function asProductOptions(value: unknown) {
  return (value ?? []) as ProductOption[];
}

function asCatalogs(value: unknown) {
  return (value ?? []) as Catalog[];
}

function asSessions(value: unknown) {
  return (value ?? []) as CatalogSession[];
}

function asCustomerSessions(value: unknown) {
  return (value ?? []) as CustomerSession[];
}

function asSessionProducts(value: unknown) {
  return (value ?? []) as SessionProduct[];
}

function assertNoError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function isMissingRelationError(
  error: { message: string } | null,
  relation: string,
) {
  return Boolean(
    error?.message.includes(`relation "public.${relation}" does not exist`),
  );
}

export async function getBootstrapData({ client, vendor }: VendorContext): Promise<BootstrapData> {
  return getVendorBootstrap(client, vendor);
}

async function getVendorBootstrap(client: SupabaseAdmin, vendor: Vendor, includeCatalogs = true): Promise<BootstrapData> {
  const [
    categoriesResult,
    productsResult,
    imagesResult,
    productOptionsResult,
    catalogsResult,
    sessionsResult,
  ] = await Promise.all([
    client
      .from("categories")
      .select("*")
      .eq("vendor_id", vendor.id)
      .is("parent_id", null)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    client
      .from("products")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false }),
    client
      .from("product_images")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    client
      .from("product_options")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    includeCatalogs ? client
      .from("catalogs")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("updated_at", { ascending: false }) : { data: [], error: null },
    includeCatalogs ? client
      .from("catalog_sessions")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false }) : { data: [], error: null },
  ]);

  assertNoError(categoriesResult.error);
  assertNoError(productsResult.error);
  assertNoError(imagesResult.error);
  if (
    productOptionsResult.error &&
    !isMissingRelationError(productOptionsResult.error, "product_options")
  ) {
    assertNoError(productOptionsResult.error);
  }
  assertNoError(catalogsResult.error);
  assertNoError(sessionsResult.error);

  const categories = asCategories(categoriesResult.data);
  const products = asProducts(productsResult.data);
  const images = asImages(imagesResult.data);
  const [imageUrls, logoUrl] = await Promise.all([
    signStorageObjects(client, "product-images", vendor.id, images.map((image) => image.storage_path)),
    includeCatalogs ? getVendorLogo(client, vendor.id, vendor.logo_path) : null,
  ]);
  const productOptions = productOptionsResult.error
    ? []
    : asProductOptions(productOptionsResult.data);
  const catalogs = asCatalogs(catalogsResult.data);
  const sessions = asSessions(sessionsResult.data);
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const imagesByProduct = new Map<string, ProductImage[]>();
  const optionsByProduct = new Map<string, ProductOption[]>();

  for (const image of images) {
    const url = imageUrls.get(image.storage_path);
    if (!url) continue;
    imagesByProduct.set(image.product_id, [
      ...(imagesByProduct.get(image.product_id) ?? []),
      { ...image, public_url: url },
    ]);
  }

  for (const option of productOptions) {
    optionsByProduct.set(option.product_id, [
      ...(optionsByProduct.get(option.product_id) ?? []),
      option,
    ]);
  }

  return {
    vendor: { ...vendor, logo_url: logoUrl },
    categories,
    products: products.map((product) => ({
      ...product,
      category: product.category_id
        ? categoryById.get(product.category_id) ?? null
        : null,
      images: imagesByProduct.get(product.id) ?? [],
      options: optionsByProduct.get(product.id) ?? [],
    })),
    catalogs,
    sessions,
  };
}

export async function saveVendor({ client, vendor }: VendorContext, input: VendorInput) {
  const { data, error } = await client
    .from("vendors")
    .update({
      business_name: input.businessName,
      contact_name: input.contactName || null,
      phone: input.phone || null,
      email: input.email || null,
      website: input.website || null,
      address: input.address || null,
      brand_color: input.brandColor,
    })
    .eq("id", vendor.id)
    .select(vendorFields)
    .single();

  assertNoError(error);
  const saved = asVendor(data);
  return { ...saved, logo_url: await getVendorLogo(client, vendor.id, saved.logo_path) };
}

export async function createCategory({ client, vendor }: VendorContext, name: string) {
  return createCategoryForVendor(client, vendor.id, name);
}

async function createCategoryForVendor(
  client: SupabaseAdmin,
  vendorId: string,
  name: string,
) {
  const slug = slugify(name);
  if (!slug) throw new Error("Category name is required");

  const { data: existing, error: existingError } = await client
    .from("categories")
    .select("*")
    .eq("vendor_id", vendorId)
    .eq("slug", slug)
    .maybeSingle();
  assertNoError(existingError);
  if (existing) return existing as Category;

  const { count, error: countError } = await client
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", vendorId);
  assertNoError(countError);

  const { data, error } = await client
    .from("categories")
    .insert({
      vendor_id: vendorId,
      name,
      slug,
      sort_order: count ?? 0,
    })
    .select("*")
    .single();
  assertNoError(error);
  return data as Category;
}

export async function assertVendorRows(
  client: SupabaseAdmin,
  vendorId: string,
  table: "products" | "categories" | "catalogs" | "product_images" | "sessions",
  ids: string[],
) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return;
  if (!uniqueIds.every(isUuid)) throw new VendorAccessError("Item not found.", 404);
  const { data, error } = await client.from(table).select("id")
    .eq("vendor_id", vendorId)
    .in("id", uniqueIds);
  assertNoError(error);
  if (data?.length !== uniqueIds.length) throw new VendorAccessError("Item not found.", 404);
}

function checkProductWrite(error: { code: string; message: string } | null) {
  if (error?.code === "23505") throw new VendorAccessError("A product already uses this SKU.", 409);
  assertNoError(error);
}

export async function saveProduct({ client, vendor }: VendorContext, input: ProductInput, productId?: string) {
  if (!productId && !input.sku) throw new VendorAccessError("SKU is required.", 422);

  await Promise.all([
    assertVendorRows(client, vendor.id, "products", [
      ...(productId ? [productId] : []),
      ...input.options.flatMap((option) => option.linkedProductId ?? []),
    ]),
    assertVendorRows(client, vendor.id, "categories",
      input.categoryId && !input.newCategoryName ? [input.categoryId] : []),
    assertVendorRows(client, vendor.id, "product_images",
      input.options.flatMap((option) => option.imageId ?? [])),
  ]);

  let categoryId = input.categoryId || null;
  if (input.newCategoryName) {
    const category = await createCategoryForVendor(
      client,
      vendor.id,
      input.newCategoryName,
    );
    categoryId = category.id;
  }

  let colourAttributes: Record<string, unknown> | undefined;
  if (input.colourName !== undefined || input.colourHex !== undefined) {
    const attributes: Record<string, unknown> = {};
    if (productId) {
      const { data, error } = await client.from("products").select("catalogue_attributes")
        .eq("vendor_id", vendor.id).eq("id", productId).single();
      assertNoError(error);
      const existing = data?.catalogue_attributes;
      if (existing && typeof existing === "object" && !Array.isArray(existing)) {
        Object.assign(attributes, existing);
      }
    }
    if (input.colourName !== undefined) attributes.colour = input.colourName || null;
    if (input.colourHex !== undefined) attributes.colour_hex = input.colourHex || null;
    colourAttributes = attributes;
  }

  const payload = {
    vendor_id: vendor.id,
    category_id: categoryId,
    sku: input.sku || null,
    name: input.name,
    material_type: input.materialType || null,
    finish_color: input.finishColor || null,
    ...(colourAttributes ? { catalogue_attributes: colourAttributes } : {}),
    description: input.description || null,
    tags: input.tags,
    featured: input.featured,
  };

  if (productId) {
    const { data, error } = await client
      .from("products")
      .update(payload)
      .eq("vendor_id", vendor.id)
      .eq("id", productId)
      .select("*")
      .single();
    checkProductWrite(error);
    await syncProductOptions(client, vendor.id, productId, input.options);
    return data as Product;
  }

  const { count, error: countError } = await client
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", vendor.id);
  assertNoError(countError);

  const { data, error } = await client
    .from("products")
    .insert({
      ...payload,
      display_order: count ?? 0,
    })
    .select("*")
    .single();
  checkProductWrite(error);
  await syncProductOptions(client, vendor.id, (data as Product).id, input.options);
  return data as Product;
}

async function syncProductOptions(
  client: SupabaseAdmin,
  vendorId: string,
  productId: string,
  options: ProductInput["options"],
) {
  const normalizedOptions = options
    .map((option) => ({
      label: (option.label || option.finishColor || "").trim(),
      ...(option.sku === undefined ? {} : { sku: option.sku || null }),
      finish_color: option.finishColor?.trim() || null,
      image_id: option.imageId || null,
      linked_product_id:
        option.linkedProductId && option.linkedProductId !== productId
          ? option.linkedProductId
          : null,
    }))
    .filter((option) => option.label);

  const { error: deleteError } = await client
    .from("product_options")
    .delete()
    .eq("vendor_id", vendorId)
    .eq("product_id", productId);
  if (isMissingRelationError(deleteError, "product_options")) {
    if (normalizedOptions.length) {
      throw new Error(
        "Product options need the product_options migration. Run supabase/schema.sql or 20260529001000_product_options.sql.",
      );
    }
    return;
  }
  assertNoError(deleteError);

  if (!normalizedOptions.length) return;

  const { error: insertError } = await client.from("product_options").insert(
    normalizedOptions.map((option, index) => ({
      vendor_id: vendorId,
      product_id: productId,
      label: option.label,
      ...("sku" in option ? { sku: option.sku } : {}),
      finish_color: option.finish_color,
      image_id: option.image_id,
      linked_product_id: option.linked_product_id,
      sort_order: index,
    })),
  );
  assertNoError(insertError);
}

export async function reorderProducts({ client, vendor }: VendorContext, productIds: string[]) {

  await assertVendorRows(client, vendor.id, "products", productIds);
  const results = await Promise.all(
    productIds.map((productId, index) =>
      client
        .from("products")
        .update({ display_order: index })
        .eq("vendor_id", vendor.id)
        .eq("id", productId),
    ),
  );

  for (const result of results) assertNoError(result.error);
  return getVendorBootstrap(client, vendor);
}

export async function saveCatalog({ client, vendor }: VendorContext, input: CatalogInput) {
  await Promise.all([
    assertVendorRows(client, vendor.id, "products", input.productIds),
    input.id && assertVendorRows(client, vendor.id, "catalogs", [input.id]),
  ]);

  const contactSnapshot = {
    businessName: vendor.business_name,
    logoUrl: vendor.logo_url,
    contactName: vendor.contact_name,
    phone: vendor.phone,
    email: vendor.email,
    website: vendor.website,
    address: vendor.address,
    brandColor: vendor.brand_color,
  };
  const payload = {
    vendor_id: vendor.id,
    title: input.title,
    cover_title: input.coverTitle || input.title,
    contact_snapshot: contactSnapshot,
    product_order: input.productIds,
    options: {
      groupedByCategory: true,
      description: input.description || "",
      layoutByProduct: input.layoutByProduct ?? {},
    },
  };

  if (input.id) {
    const { data, error } = await client
      .from("catalogs")
      .update(payload)
      .eq("vendor_id", vendor.id)
      .eq("id", input.id)
      .select("*")
      .single();
    assertNoError(error);
    return data as Catalog;
  }

  const { data, error } = await client
    .from("catalogs")
    .insert(payload)
    .select("*")
    .single();
  assertNoError(error);
  return data as Catalog;
}

export async function createCatalogSession({ client, vendor }: VendorContext, catalogId: string) {
  const appUrl = getAppUrl();
  await assertVendorRows(client, vendor.id, "catalogs", [catalogId]);
  const { data, error } = await client
    .from("catalog_sessions")
    .insert({
      vendor_id: vendor.id,
      catalog_id: catalogId,
    })
    .select("*")
    .single();
  assertNoError(error);

  const session = data as CatalogSession;
  return {
    session,
    url: `${appUrl}/session/${session.id}`,
  };
}

export async function getCustomerSessionSummaries({ client, vendor }: VendorContext) {
  const [bootstrap, sessionsResult, sessionProductsResult, summaryEvents] = await Promise.all([
    getVendorBootstrap(client, vendor, false),
    client
      .from("sessions")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("updated_at", { ascending: false }),
    client.from("session_products").select("*").eq("vendor_id", vendor.id).order("sort_order"),
    readAll<SessionEvent>((from, to) => client.from("session_events").select("*")
      .eq("vendor_id", vendor.id)
      .in("event_type", [...selectionEventTypes, "session_opened", "revisit"])
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(from, to).returns<SessionEvent[]>()),
  ]);

  assertNoError(sessionsResult.error);
  assertNoError(sessionProductsResult.error);

  const sessions = asCustomerSessions(sessionsResult.data);
  const productsBySession = new Map<string, SessionProduct[]>();
  const eventsBySession = new Map<string, SessionEvent[]>();
  for (const item of asSessionProducts(sessionProductsResult.data)) {
    const products = productsBySession.get(item.session_id);
    if (products) products.push(item);
    else productsBySession.set(item.session_id, [item]);
  }
  for (const event of summaryEvents) {
    const events = eventsBySession.get(event.session_id);
    if (events) events.push(event);
    else eventsBySession.set(event.session_id, [event]);
  }
  const productById = new Map(
    bootstrap.products.map((product) => [product.id, product]),
  );

  return {
    vendor,
    sessions: sessions.map((session): CustomerSessionSummary => {
      const products = (productsBySession.get(session.id) ?? [])
        .map((item) => productById.get(item.product_id))
        .filter((product): product is ProductWithImages => Boolean(product));
      const sessionEvents = eventsBySession.get(session.id) ?? [];
      // Replay oldest first so the latest customer choice wins.
      const state = getSessionInteractionState(sessionEvents.slice().reverse());

      return {
        ...session,
        products,
        events: sessionEvents,
        shortlisted_product_ids: state.shortlistedProductIds,
        discussed_product_ids: state.discussedProductIds,
        revisit_count: sessionEvents.filter(
          (event) => event.event_type === "revisit",
        ).length,
        note_count: sessionEvents.filter((event) => event.event_type === "note_added")
          .length,
      };
    }),
  };
}

export async function getCustomerSessionActivity({ client, vendor }: VendorContext, sessionId: string) {
  await assertVendorRows(client, vendor.id, "sessions", [sessionId]);
  return readAll<SessionActivityEvent>((from, to) => client.from("session_events").select("id,event_type,product_id,created_at")
    .eq("vendor_id", vendor.id).eq("session_id", sessionId)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(from, to).returns<SessionActivityEvent[]>());
}

export async function createCustomerSession({ client, vendor }: VendorContext, input: SessionCreateInput) {
  return createVendorSession(client, vendor.id, input);
}

async function createVendorSession(client: SupabaseAdmin, vendorId: string, input: SessionCreateInput) {
  const appUrl = getAppUrl();
  const productIds = [...new Set(input.productIds)];
  await Promise.all([
    assertVendorRows(client, vendorId, "products", productIds),
    assertVendorRows(client, vendorId, "catalogs", input.catalogId ? [input.catalogId] : []),
  ]);
  const shareToken = crypto.randomUUID().replace(/-/g, "");
  const { data, error } = await client
    .from("sessions")
    .insert({
      vendor_id: vendorId,
      catalog_id: input.catalogId || null,
      title: input.title,
      customer_name: input.customerName || null,
      share_token: shareToken,
    })
    .select("*")
    .single();
  assertNoError(error);

  const session = data as CustomerSession;
  const productRows = productIds.map((productId, index) => ({
    session_id: session.id,
    vendor_id: vendorId,
    product_id: productId,
    sort_order: index,
  }));

  const { error: productsError } = await client
    .from("session_products")
    .insert(productRows);
  if (productsError) {
    const { error: cleanupError } = await client.from("sessions").delete()
      .eq("vendor_id", vendorId).eq("id", session.id);
    assertNoError(cleanupError);
    assertNoError(productsError);
  }

  return {
    session,
    url: `${appUrl}/session/${session.share_token}`,
  };
}

export async function updateCustomerSessionStatus(
  { client, vendor }: VendorContext,
  sessionId: string,
  input: SessionStatusInput,
) {
  if (!isUuid(sessionId)) throw new VendorAccessError("Session not found.", 404);
  const target = client.from("sessions")
    .update({ status: input.status })
    .eq("vendor_id", vendor.id)
    .eq("id", sessionId);
  if (input.expectedUpdatedAt) target.eq("updated_at", input.expectedUpdatedAt);

  const { data, error } = await target.select("*").maybeSingle();
  assertNoError(error);
  if (data) return data as CustomerSession;

  const { data: current, error: readError } = await client.from("sessions")
    .select("*").eq("vendor_id", vendor.id).eq("id", sessionId).maybeSingle();
  assertNoError(readError);
  if (!current) throw new VendorAccessError("Session no longer exists in this workspace.", 404);
  if (input.expectedUpdatedAt && current.status === input.status) return current as CustomerSession;
  throw new VendorAccessError("Session changed since it was loaded. Review the latest status before trying again.", 409);
}

export async function duplicateCustomerSession({ client, vendor }: VendorContext, sessionId: string) {
  await assertVendorRows(client, vendor.id, "sessions", [sessionId]);
  const { data: sourceData, error: sourceError } = await client
    .from("sessions")
    .select("*")
    .eq("vendor_id", vendor.id)
    .eq("id", sessionId)
    .single();
  assertNoError(sourceError);
  const source = sourceData as CustomerSession;

  const { data: productData, error: productError } = await client
    .from("session_products")
    .select("*")
    .eq("vendor_id", vendor.id)
    .eq("session_id", source.id)
    .order("sort_order", { ascending: true });
  assertNoError(productError);

  return createVendorSession(client, vendor.id, {
    title: `Copy of ${source.title}`,
    customerName: source.customer_name ?? "",
    catalogId: source.catalog_id,
    productIds: asSessionProducts(productData).map((item) => item.product_id),
  });
}

async function getSharedProducts(client: SupabaseAdmin, vendorId: string, productIds: string[]) {
  if (!productIds.length) return { products: [], categories: [] };

  const [productsResult, imagesResult] = await Promise.all([
    client.from("products").select("id,sku,name,category_id,description,material_type,finish_color,tags")
      .eq("vendor_id", vendorId).in("id", productIds),
    client.from("product_images").select("product_id,storage_path,alt_text,is_primary")
      .eq("vendor_id", vendorId).in("product_id", productIds).order("sort_order"),
  ]);
  assertNoError(productsResult.error);
  assertNoError(imagesResult.error);

  const products = productsResult.data ?? [];
  const categoryIds = [...new Set(products.flatMap(({ category_id }) => category_id ?? []))];
  const [imageUrls, categoriesResult] = await Promise.all([
    signStorageObjects(client, "product-images", vendorId,
      (imagesResult.data ?? []).map((image) => image.storage_path)),
    categoryIds.length
      ? client.from("categories").select("id,name").eq("vendor_id", vendorId).in("id", categoryIds)
      : { data: [], error: null },
  ]);
  assertNoError(categoriesResult.error);

  const productsById = new Map(products.map((product) => [product.id, product]));
  return {
    categories: categoriesResult.data ?? [],
    products: productIds.flatMap((id) => {
      const product = productsById.get(id);
      if (!product) return [];
      const images = (imagesResult.data ?? [])
        .filter((image) => image.product_id === id)
        .flatMap(({ storage_path, alt_text, is_primary }) => {
          const url = imageUrls.get(storage_path);
          return url ? [{ public_url: url, alt_text, is_primary }] : [];
        });
      return [{ ...product, images }];
    }),
  };
}

export async function getVendorLogo(client: SupabaseAdmin, vendorId: string, path: string | null) {
  if (!path) return null;
  const urls = await signStorageObjects(client, "catalog-assets", vendorId, [path]);
  return urls.get(path) ?? null;
}

async function getSharedVendor(client: SupabaseAdmin, vendorId: string) {
  const { data, error } = await client.from("vendors")
    .select("business_name,logo_path,phone,email,address").eq("id", vendorId).single();
  assertNoError(error);
  const { logo_path, ...vendor } = data!;
  return { ...vendor, logo_url: await getVendorLogo(client, vendorId, logo_path) };
}

export async function getCollaborativeSessionBundle(
  token: string,
): Promise<CollaborativeSessionBundle | null> {
  const client = getSupabaseAdmin();
  const session = await findCustomerSession(client, token);
  if (!session) return null;

  const [vendor, membership, events] = await Promise.all([
    client.from("vendors").select("business_name,phone").eq("id", session.vendor_id).single(),
    readAll<Pick<SessionProduct, "product_id">>((from, to) => client.from("session_products").select("product_id")
      .eq("vendor_id", session.vendor_id).eq("session_id", session.id).order("sort_order").order("product_id")
      .range(from, to)),
    readAll<Pick<SessionEvent, "event_type" | "product_id" | "metadata">>((from, to) => client.from("session_events")
      .select("event_type,product_id,metadata")
      .eq("vendor_id", session.vendor_id).eq("session_id", session.id)
      .in("event_type", selectionEventTypes)
      .order("selection_version", { ascending: true, nullsFirst: true }).order("created_at").order("id")
      .range(from, to)),
  ]);
  assertNoError(vendor.error);

  const shared = await getSharedProducts(client, session.vendor_id, membership.map((item) => item.product_id));
  const productIds = new Set(shared.products.map((product) => product.id));
  const state = getSessionInteractionState(events.filter(
    (event) => event.product_id !== null && productIds.has(event.product_id),
  ));
  const notesByProduct = Object.fromEntries(
    Object.entries(state.notesByProduct).map(([id, events]) => [
      id, events.flatMap((event) => {
        const note = getRecordMetadata(event.metadata).note;
        return typeof note === "string" && note.trim() ? [note] : [];
      }),
    ]),
  );

  return {
    session: { title: session.title, customer_name: session.customer_name, share_token: session.share_token },
    vendor: vendor.data!,
    ...shared,
    shortlistedProductIds: state.shortlistedProductIds,
    discussedProductIds: state.discussedProductIds,
    notesByProduct,
    decisionsByProduct: state.decisionsByProduct,
  };
}

export async function recordCustomerSessionEvent(
  token: string,
  input: SessionEventInput,
) {
  const client = getSupabaseAdmin();
  const session = await findCustomerSession(client, token);
  if (!session) throw new VendorAccessError("Session not found.", 404);

  const { eventType, productId, visitorKey } = input;
  const metadata: Record<string, unknown> = { visitorKey };
  if (eventType === "session_opened") {
    const { data: previousEvents, error: previousError } = await client
      .from("session_events")
      .select("id")
      .eq("vendor_id", session.vendor_id)
      .eq("session_id", session.id)
      .eq("event_type", "session_opened")
      .eq("metadata->>visitorKey", visitorKey ?? "")
      .limit(1);
    assertNoError(previousError);

    const isRevisit = Boolean(visitorKey && previousEvents?.length);
    const events = [ "session_opened", ...(isRevisit ? ["revisit"] : []) ].map((type) => ({
      vendor_id: session.vendor_id,
      session_id: session.id,
      event_type: type,
      metadata: { ...metadata, isRevisit },
    }));
    const [eventInsert, sessionUpdate] = await Promise.all([
      client.from("session_events").insert(events),
      client.from("sessions").update({
        open_count: session.open_count + 1,
        last_opened_at: new Date().toISOString(),
      }).eq("vendor_id", session.vendor_id).eq("id", session.id),
    ]);
    assertNoError(eventInsert.error);
    assertNoError(sessionUpdate.error);
    return;
  }

  const compareIds = eventType === "compare_opened" ? input.metadata.compareIds : undefined;
  if (compareIds !== undefined && (
    !Array.isArray(compareIds) || compareIds.length > 3 ||
    !compareIds.every((id) => typeof id === "string" && isUuid(id))
  )) throw new VendorAccessError("Invalid comparison.", 422);
  const ids = [...new Set([...(productId ? [productId] : []), ...(compareIds ?? [])])];
  if (eventType !== "compare_opened" && !productId) {
    throw new VendorAccessError("A product is required.", 422);
  }
  if (ids.length) {
    const { data, error } = await client.from("session_products").select("product_id")
      .eq("vendor_id", session.vendor_id).eq("session_id", session.id).in("product_id", ids);
    assertNoError(error);
    if (data?.length !== ids.length) throw new VendorAccessError("Product not found in selection.", 404);
  }

  if (eventType === "note_added") {
    const note = input.metadata.note;
    if (typeof note !== "string" || !note.trim() || note.length > 10000) {
      throw new VendorAccessError("Invalid note.", 422);
    }
    metadata.note = note.trim();
  }
  if (eventType === "product_shortlisted" || eventType === "discussed") {
    metadata.selected = input.metadata.selected !== false;
  }
  if (eventType === "product_decision") {
    metadata.decision = customerDecisionSchema.parse(input.metadata.decision);
  }
  if (compareIds !== undefined) metadata.compareIds = compareIds;

  const { error } = await client.from("session_events").insert({
    vendor_id: session.vendor_id,
    session_id: session.id,
    event_type: eventType,
    product_id: productId ?? null,
    metadata,
  });
  if (error?.code === "PT409") throw new VendorAccessError(error.message, 409);
  assertNoError(error);
}

async function getLegacySession(client: SupabaseAdmin, token: string) {
  if (!isUuid(token)) throw new VendorAccessError("Catalog link not found.", 404);
  const { data, error } = await client.from("catalog_sessions")
    .select("id,vendor_id,catalog_id,open_count,revisit_count,total_time_seconds")
    .eq("id", token).maybeSingle();
  assertNoError(error);
  if (!data) throw new VendorAccessError("Catalog link not found.", 404);
  return data;
}

export async function getSessionBundle(token: string): Promise<SessionBundle> {
  const client = getSupabaseAdmin();
  const session = await getLegacySession(client, token);
  const [vendor, catalogResult] = await Promise.all([
    getSharedVendor(client, session.vendor_id),
    client.from("catalogs").select("title,cover_title,options,product_order")
      .eq("vendor_id", session.vendor_id).eq("id", session.catalog_id).single(),
  ]);
  assertNoError(catalogResult.error);
  const catalog = catalogResult.data!;
  const productIds = Array.isArray(catalog.product_order)
    ? catalog.product_order.filter((value): value is string => typeof value === "string" && isUuid(value))
    : [];
  return {
    session: { id: session.id },
    catalog: { title: catalog.title, cover_title: catalog.cover_title, options: catalog.options },
    vendor,
    ...await getSharedProducts(client, session.vendor_id, productIds),
  };
}

export async function trackSessionOpen(token: string, visitorKey: string) {
  const client = getSupabaseAdmin();
  const session = await getLegacySession(client, token);
  const { count, error: countError } = await client.from("catalog_session_visits")
    .select("id", { count: "exact", head: true })
    .eq("vendor_id", session.vendor_id).eq("session_id", session.id).eq("visitor_key", visitorKey);
  assertNoError(countError);

  const isRevisit = (count ?? 0) > 0;
  const { data: visitData, error: visitError } = await client.from("catalog_session_visits")
    .insert({
      vendor_id: session.vendor_id,
      session_id: session.id,
      visitor_key: visitorKey,
      last_seen_at: new Date().toISOString(),
    }).select("id").single();
  assertNoError(visitError);

  const { error } = await client.from("catalog_sessions")
    .update({
      open_count: session.open_count + 1,
      revisit_count: session.revisit_count + (isRevisit ? 1 : 0),
      last_opened_at: new Date().toISOString(),
    }).eq("vendor_id", session.vendor_id).eq("id", session.id);
  assertNoError(error);
  return { visitId: (visitData as { id: string }).id, isRevisit };
}

export async function trackSessionHeartbeat(token: string, visitId: string, elapsedSeconds: number) {
  const client = getSupabaseAdmin();
  const session = await getLegacySession(client, token);
  const { data: visit, error: visitError } = await client.from("catalog_session_visits")
    .select("time_spent_seconds").eq("vendor_id", session.vendor_id)
    .eq("session_id", session.id).eq("id", visitId).maybeSingle();
  assertNoError(visitError);
  if (!visit) throw new VendorAccessError("Visit not found.", 404);
  const delta = Math.max(0, elapsedSeconds - visit.time_spent_seconds);
  if (!delta) return { delta };

  const [visitUpdate, sessionUpdate] = await Promise.all([
    client.from("catalog_session_visits").update({
      time_spent_seconds: elapsedSeconds,
      last_seen_at: new Date().toISOString(),
    }).eq("vendor_id", session.vendor_id).eq("session_id", session.id).eq("id", visitId),
    client.from("catalog_sessions").update({
      total_time_seconds: session.total_time_seconds + delta,
    }).eq("vendor_id", session.vendor_id).eq("id", session.id),
  ]);
  assertNoError(visitUpdate.error);
  assertNoError(sessionUpdate.error);
  return { delta };
}

function isUuid(value: string) {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

async function findCustomerSession(client: SupabaseAdmin, token: string) {
  if (!/^(?:[\da-f]{20}|[\da-f]{32})$/i.test(token)) return null;
  const { data, error } = await client.from("sessions")
    .select("id,vendor_id,title,customer_name,share_token,open_count")
    .eq("share_token", token).maybeSingle();
  assertNoError(error);
  return data;
}

type InteractionEvent = Pick<SessionEvent, "event_type" | "product_id" | "metadata">;

export function getSessionInteractionState(events: InteractionEvent[]) {
  const shortlistState = new Map<string, boolean>();
  const discussedState = new Map<string, boolean>();
  const decisions = new Map<string, CustomerDecision>();
  const notesByProduct: Record<string, InteractionEvent[]> = {};

  for (const event of events) {
    if (event.event_type === "product_shortlisted" && event.product_id) {
      const metadata = getRecordMetadata(event.metadata);
      shortlistState.set(event.product_id, metadata.selected !== false);
      if (metadata.selected === false) decisions.delete(event.product_id);
    }

    if (event.event_type === "product_decision" && event.product_id && shortlistState.get(event.product_id)) {
      const decision = customerDecisionSchema.safeParse(getRecordMetadata(event.metadata).decision);
      if (decision.success) decisions.set(event.product_id, decision.data);
    }

    if (event.event_type === "discussed" && event.product_id) {
      const metadata = getRecordMetadata(event.metadata);
      discussedState.set(event.product_id, metadata.selected !== false);
    }

    if (event.event_type === "note_added" && event.product_id) {
      notesByProduct[event.product_id] = [
        ...(notesByProduct[event.product_id] ?? []),
        event,
      ];
    }
  }

  return {
    shortlistedProductIds: Array.from(shortlistState.entries())
      .filter(([, selected]) => selected)
      .map(([productId]) => productId),
    removedFromShortlistIds: Array.from(shortlistState.entries())
      .filter(([, selected]) => !selected)
      .map(([productId]) => productId),
    discussedProductIds: Array.from(discussedState.entries())
      .filter(([, selected]) => selected)
      .map(([productId]) => productId),
    notesByProduct,
    decisionsByProduct: Object.fromEntries(decisions),
  };
}

function getRecordMetadata(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
