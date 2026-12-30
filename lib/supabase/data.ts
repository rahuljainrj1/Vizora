import { kitchenAmount, linkedIds, type KitchenPlan } from "../kitchen-plan";
import { snapshotWithPreviews, readKitchen } from "../session/kitchen-snapshot";
import { approvalAction, designReview, fullyConfirmed, lastApproval } from "@/lib/session/design-approval";
import { comparisonQuantities, planSchema, restorePlan, storedPart } from "@/lib/railing-plan";
import { sessionActivity, type InsightEvent } from "@/lib/showroom-insights";
import { salesAction, currentQuotes, type ActionQuote } from "@/lib/sales-action";
import { savedComparison } from "@/lib/session/comparison";
import { requestedIds, requestedItems, selectionEventTypes, sessionAccessSchema } from "@/lib/schemas/session";
import type { z } from "zod";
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
import { vendorProfileColumns, type VendorInput } from "@/lib/schemas/vendor";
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
    .update(vendorProfileColumns(input))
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

export async function saveProduct({ client, vendor }: VendorContext, input: ProductInput, target?: string | { createId: string }) {
  const productId = typeof target === "string" ? target : undefined;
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

  // Read one row from products_vendor_order_idx. Counting the catalogue
  // also reuses existing positions after a product has been removed.
  const { data: last, error: orderError } = await client.from("products")
    .select("display_order").eq("vendor_id", vendor.id)
    .order("display_order", { ascending: false }).limit(1).maybeSingle();
  assertNoError(orderError);

  const { data, error } = await client
    .from("products")
    .insert({
      ...payload,
      ...(typeof target === "object" ? { id: target.createId } : {}),
      display_order: (last?.display_order ?? -1) + 1,
    })
    .select("*")
    .single();
  checkProductWrite(error);
  if (input.options.length) await syncProductOptions(client, vendor.id, (data as Product).id, input.options);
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
  const [bootstrap, sessionsResult, sessionProductsResult, summaryEvents, quotes] = await Promise.all([
    getVendorBootstrap(client, vendor, false),
    client
      .from("sessions")
      .select("*")
      .eq("vendor_id", vendor.id)
      .order("updated_at", { ascending: false }),
    client.from("session_products").select("*").eq("vendor_id", vendor.id).order("sort_order"),
    readAll<SessionEvent>((from, to) => client.from("session_events").select("*")
      .eq("vendor_id", vendor.id)
      .in("event_type", [...selectionEventTypes, "session_opened", "revisit", "estimate_requested", "estimate_accepted", "estimate_changes_requested"])
      .order("selection_version", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(from, to).returns<SessionEvent[]>()),
    readAll<ActionQuote>((from, to) => client.from("estimates")
      .select("id,session_id,revision,status").eq("vendor_id", vendor.id)
      .order("id").range(from, to)).catch(() => null),
  ]);

  const latest = currentQuotes(quotes ?? []);
  const now = Date.now();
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
      const sessionItems = productsBySession.get(session.id) ?? [];
      const products = sessionItems
        .map((item) => productById.get(item.product_id))
        .filter((product): product is ProductWithImages => Boolean(product));
      const sessionEvents = eventsBySession.get(session.id) ?? [];
      const request = sessionEvents.find(event => event.event_type === "estimate_requested");
      const items = request && requestedItems.safeParse(getRecordMetadata(request.metadata).items);
      // Replay oldest first so the latest customer choice wins.
      const state = getSessionInteractionState(sessionEvents.slice().reverse());

      const plan = session.railing_plan ?? restorePlan(sessionItems);
      const approval = lastApproval(sessionEvents.slice().reverse());
      const kitchen = readKitchen(sessionItems);
      const review = (approval || kitchen) && designReview(kitchen ?? plan, products, products.flatMap(p => p.options), session.id);
      const history: InsightEvent[] = [];
      let viewed = false;
      for (const event of sessionEvents) {
        if (event.event_type === "session_opened") { viewed = true; continue; }
        if (event.event_type === "comparison_changed") continue;
        const meta = getRecordMetadata(event.metadata);
        history.push({
          id: event.id, session_id: session.id, created_at: event.created_at, product_id: event.product_id,
          event_type: event.event_type, selection_version: event.selection_version,
          selected: meta.selected === false ? "false" : null,
          decision: typeof meta.decision === "string" ? meta.decision : null,
          estimateId: typeof meta.estimateId === "string" && isUuid(meta.estimateId) ? meta.estimateId : null,
        });
      }
      const signal = sessionActivity(session, history, viewed, now).followUps[0];
      const action = salesAction(session, signal, latest.get(session.id));
      return {
        ...session,
        railing_plan: plan,
        kitchenFeedback:kitchen?sessionEvents.flatMap(e=>{
          const note=getRecordMetadata(e.metadata).note;
          return e.event_type==="note_added"&&typeof note==="string"&&note.startsWith("Kitchen ")?[note]:[];
        }):undefined,
        kitchenReview: kitchen ? review : undefined,
        designApproval: review && approval?.version === review.version &&
          fullyConfirmed(review, state.decisionsByProduct, state.shortlistedProductIds) ? approval : undefined,
        products,
        recommendedProductIds: sessionItems[0]?.recommended === undefined ? undefined :
          sessionItems.filter(item => item.recommended).map(item => item.product_id),
        nextAction: !quotes && action && !session.sale
          ? { label: "Review session", reason: "Estimate status unavailable", tab: "overview", rank: 7 }
          : action,
        estimateRequest: request && items?.success
          ? { id: request.id, createdAt: request.created_at, items: items.data } : undefined,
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
  return readAll<SessionActivityEvent>((from, to) => client.from("session_events").select("id,event_type,product_id,created_at,note:metadata->>note")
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
  const plan = input.railingPlan;
  const kitchen=input.kitchenPlan;
  if(kitchen){
    const ids=linkedIds(kitchen.views);
    if(ids.length){
      const rows=await client.from("products").select("id,name").eq("vendor_id",vendorId).in("id",ids);
      assertNoError(rows.error);
      const names=new Map<string,string>(rows.data?.map(p=>[p.id,p.name]));
      for(const view of kitchen.views)for(const ref of Object.values(view.refs)){
        const name=names.get(ref.id);
        if(!name)throw new VendorAccessError("Review missing kitchen products.",422);
        ref.name=name.slice(0,180);
      }
    }
  }
  const kitchenRows=kitchen && await snapshotWithPreviews(kitchen,productIds,input.kitchenPreviews);
  const finishes = plan?.parts.filter(p => p.variant) ?? kitchen?.views.flatMap(view=>Object.values(view.refs).filter(r=>r.variant)) ?? [];

  if (finishes.length) {
    const result = await client.from("product_options").select("id,product_id,label")
      .eq("vendor_id",vendorId).in("id",finishes.map(p=>p.variant));
    assertNoError(result.error);
    for (const part of finishes) {
      const option = result.data?.find(o => o.product_id === part.id && o.id === part.variant);
      if (!option) throw new Error("A selected finish is unavailable. Review the selected products.");

    }
  }
  const shareToken = crypto.randomUUID().replace(/-/g, "");
  const insertSession = (structured: boolean) => client
    .from("sessions")
    .insert({
      ...(structured && plan ? { railing_plan: plan } : {}),
      vendor_id: vendorId,
      catalog_id: input.catalogId || null,
      title: input.title,
      customer_name: input.customerName || null,
      customer_email: input.customerEmail || null,
      customer_phone: input.customerPhone || null,
      assigned_salesperson: input.assignedSalesperson || null,
      share_token: shareToken,
    })
    .select("*")
    .single();
  let result = await insertSession(Boolean(plan));
  if (plan && result.error && ["PGRST204","42703"].includes(result.error.code) && result.error.message.includes("railing_plan")) {
    result = await insertSession(false);
  }
  assertNoError(result.error);
  const session = result.data as CustomerSession;
  const notes = new Map(plan?.parts.map(part => [
    part.id, storedPart(plan,part),
  ]));
  const productRows = productIds.map((productId, index) => ({
    session_id: session.id,
    vendor_id: vendorId,
    product_id: productId,
    ...(plan && !session.railing_plan ? { sales_note: notes.get(productId) } : {}),
    ...(kitchenRows ? {sales_note:kitchenRows.get(productId)} : {}),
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

  if (input.publish) {
    const { data, error } = await client.from("sessions").update({ public_access: "published" })
      .eq("vendor_id", vendorId).eq("id", session.id).select("*").single();
    assertNoError(error);
    return { session: data as CustomerSession, url: `${appUrl}/session/${session.share_token}` };
  }
  return { session, url: null };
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

export async function updateCustomerSessionAccess(
  { client, vendor }: VendorContext,
  sessionId: string,
  { action, expectedAccess, expectedToken }: z.infer<typeof sessionAccessSchema>,
) {
  if (!isUuid(sessionId)) throw new VendorAccessError("Session not found.", 404);
  const next = { publish: "published", unpublish: "unpublished", revoke: "revoked" } as const;
  if (expectedAccess === "revoked" && action === "unpublish") {
    throw new VendorAccessError("Publish a new link before unpublishing.", 409);
  }
  const { data, error } = await client.from("sessions")
    .update({
      public_access: next[action],
      ...(action === "publish" && expectedAccess === "revoked"
        ? { share_token: crypto.randomUUID().replace(/-/g, "") } : {}),
    })
    .eq("id", sessionId).eq("vendor_id", vendor.id)
    .eq("public_access", expectedAccess).eq("share_token", expectedToken)
    .select("*").maybeSingle();
  assertNoError(error);
  if (data) return data as CustomerSession;
  await assertVendorRows(client, vendor.id, "sessions", [sessionId]);
  throw new VendorAccessError("The link changed. Review its latest status and try again.", 409);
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
    customerEmail: source.customer_email ?? "",
    customerPhone: source.customer_phone ?? "",
    assignedSalesperson: source.assigned_salesperson ?? "",
    catalogId: source.catalog_id,
    productIds: asSessionProducts(productData).map((item) => item.product_id),
  });
}

async function getSharedProducts(client: SupabaseAdmin, vendorId: string, productIds: string[], token?: string) {
  if (!productIds.length) return { products: [], categories: [] };

  // Fetch names in parallel for customer links. Only return referenced categories.
  const [productsResult, imagesResult, names] = await Promise.all([
    client.from("products").select("id,sku,name,category_id,description,material_type,finish_color,tags")
      .eq("vendor_id", vendorId).in("id", productIds),
    client.from("product_images").select("id,product_id,storage_path,alt_text,is_primary")
      .eq("vendor_id", vendorId).in("product_id", productIds).order("sort_order"),
    token ? client.from("categories").select("id,name").eq("vendor_id",vendorId) : null,
  ]);
  assertNoError(productsResult.error);
  assertNoError(imagesResult.error);

  const products = productsResult.data ?? [];
  const categoryIds = [...new Set(products.flatMap(({ category_id }) => category_id ?? []))];
  const [imageUrls, categoriesResult] = await Promise.all([
    token ? new Map<string, string>() : signStorageObjects(client, "product-images", vendorId,
      (imagesResult.data ?? []).map((image) => image.storage_path)),
    names?.data && categoryIds.every(id=>names.data.some(c=>c.id===id))
      ? {data:names.data.filter(c=>categoryIds.includes(c.id)),error:null}
      : categoryIds.length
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
        .flatMap(({ id, storage_path, alt_text, is_primary }) => {
          const url = token ? `/api/session/${token}/media/${id}` : imageUrls.get(storage_path);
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

type PublicSessionState = {
  canRequestEstimate?: boolean;
  requestedProductIds?: string[];
  id: string;
  vendor_id: string;
  title: string;
  customer_name: string | null;
  selectionVersion: number;
  productIds: string[];
  events: InteractionEvent[];
};

function isCustomerToken(token: string) {
  return /^(?:[\da-f]{20}|[\da-f]{32})$/i.test(token);
}

export async function readPublicSession(client: SupabaseAdmin, token: string) {
  if (!isCustomerToken(token)) return null;
  const { data, error } = await client.rpc("get_public_session_state", { p_token: token });
  assertNoError(error);
  return data as PublicSessionState | null;
}

function publicSelection(session: PublicSessionState) {
  const state = getSessionInteractionState(session.events);
  const notesByProduct = Object.fromEntries(
    Object.entries(state.notesByProduct).map(([id, events]) => [
      id, events.flatMap((event) => {
        const note = getRecordMetadata(event.metadata).note;
        return typeof note === "string" && note.trim() ? [note] : [];
      }),
    ]),
  );
  return {
    designApproval: lastApproval(session.events),
    canRequestEstimate: session.canRequestEstimate,
    requestedProductIds: session.requestedProductIds,
    selectionVersion: session.selectionVersion,
    shortlistedProductIds: state.shortlistedProductIds,
    discussedProductIds: state.discussedProductIds,
    decisionsByProduct: state.decisionsByProduct,
    notesByProduct,
    comparisonProductIds: savedComparison(session.events, session.productIds),
  };
}

async function recommendations(client: SupabaseAdmin, session: PublicSessionState) {
  const { data, error } = await client.from("session_products").select("product_id")
    .eq("vendor_id", session.vendor_id).eq("session_id", session.id).eq("recommended", true);
  // An optional badge must not prevent customers from using a link during deployment.
  if (error) return undefined;
  const available = new Set(session.productIds);
  return data.map(row => row.product_id as string).filter(id => available.has(id));
}

export async function getPublicSessionSelection(token: string) {
  const client = getSupabaseAdmin();
  const session = await readPublicSession(client, token);
  if (!session) throw new VendorAccessError("This customer link is unavailable.", 404);
  return { ...publicSelection(session), recommendedProductIds: await recommendations(client, session) };
}

export async function getCollaborativeSessionBundle(token: string,streamKitchen=false,onPlan?:(plan:KitchenPlan|undefined)=>void): Promise<CollaborativeSessionBundle | null> {
  const client = getSupabaseAdmin();
  const session = await readPublicSession(client, token);
  if (!session) return null;
  const rows=Promise.resolve(client.from("session_products").select("product_id,sales_note")
    .eq("vendor_id",session.vendor_id).eq("session_id",session.id).like("sales_note","[vizora-%"));
  const kitchenRead=rows.then(result=>readKitchen(result.data??[]));
  if(onPlan)void kitchenRead.then(onPlan,()=>onPlan(undefined));
  // Start resolving textures independently of viewer counts and product images.
  const assets=streamKitchen?kitchenRead.then(async plan=>{
    if(!plan)return null;
    const {publicKitchen}=await import("../session/public-kitchen");
    return publicKitchen(token,session,plan);
  }).catch(()=>null):undefined;
  const fetchFinishes=(variants:(string|undefined)[])=>variants.length ? client.from("product_options").select("id,product_id,label,finish_color")
    .eq("vendor_id", session.vendor_id).in("id", variants.filter((id):id is string=>!!id)) : { data: [] };
  const [recommendedProductIds, vendor, shared, viewers, measurements, planRows, kitchenFinishes] = await Promise.all([
    recommendations(client, session),
    client.from("vendors").select("business_name,phone").eq("id", session.vendor_id).single(),
    getSharedProducts(client, session.vendor_id, session.productIds, token),
    client.from("session_events").select("id", { count: "exact", head: true })
      .eq("vendor_id", session.vendor_id).eq("session_id", session.id).eq("event_type", "session_opened"),
    client.from("sessions").select("railing_plan").eq("vendor_id",session.vendor_id)
      .eq("id",session.id).eq("share_token",token).eq("public_access","published").maybeSingle(),
    rows,
    kitchenRead.then(async plan=>plan?await fetchFinishes(Object.values(plan.views[0].refs).map(r=>r.variant).filter(Boolean)):null),
  ]);
  assertNoError(vendor.error);
  assertNoError(viewers.error);
  let sharedPlan = measurements.data?.railing_plan;
  if (!sharedPlan && (!measurements.error || ["42703","PGRST204"].includes(measurements.error.code))) {
    sharedPlan = restorePlan(planRows.data ?? []);
  }
  const kitchen=await kitchenRead;
  const finishes = kitchenFinishes ?? await fetchFinishes(planSchema.safeParse(sharedPlan).data?.parts.map(part=>part.variant).filter(Boolean) ?? []);
  return {
    kitchenAssets:kitchen?assets:undefined,
    design: designReview(kitchen ?? sharedPlan, shared.products, finishes.data ?? [], session.id),
    session: { title: session.title, customer_name: session.customer_name, share_token: token },
    vendor: vendor.data!,
    recommendedProductIds,
    measuredQuantities: kitchen ? Object.fromEntries(kitchen.parts.map(p=>[p.id,kitchenAmount(p)+" "+p.unit])) : comparisonQuantities(sharedPlan,shared.products.map(p=>p.id)),
    viewerCount: viewers.count ?? 0,
    ...shared,
    ...publicSelection(session),
  };
}

// Share overlapping reads only after every request has passed the public access check.
const pendingImages=new Map<string,Promise<Blob|null>>();
const recentImages=new Map<string,{image:Blob;expires:number}>();

async function alternativePath(client:SupabaseAdmin,token:string,imageId:string){
  const session=await readPublicSession(client,token);
  if(!session)return null;
  const rows=await client.from("session_products").select("product_id,sales_note")
    .eq("vendor_id",session.vendor_id).eq("session_id",session.id);
  const plan=readKitchen(rows.data??[]);
  if(!plan||plan.views.length<2)return null;
  const {publicKitchenMaps}=await import("../session/public-kitchen");
  const views=await publicKitchenMaps(token,session,plan);
  const target="/api/session/"+token+"/media/"+imageId;
  const allowed=views.slice(1).some(view=>Object.values(view).some(asset=>asset&&Object.values(asset.maps).includes(target)));
  if(!allowed)return null;
  const row=await client.from("product_images").select("storage_path").eq("vendor_id",session.vendor_id).eq("id",imageId).maybeSingle();
  const path=row.data?.storage_path;
  return path?.startsWith(session.vendor_id+"/")?path:null;
}
export async function getPublicSessionImage(token: string, imageId: string) {
  if (!isCustomerToken(token) || !isUuid(imageId)) return null;
  const client = getSupabaseAdmin();
  const { data: directPath, error: pathError } = await client.rpc("get_public_session_image_path", {
    p_token: token, p_image: imageId,
  });
  assertNoError(pathError);
  const path=directPath??await alternativePath(client,token,imageId);
  if (typeof path !== "string" || path.split("/").some((part) => !part || part === "." || part === "..")) return null;
  // Cache private bytes by immutable storage path only after fresh authorization.
  const cached=recentImages.get(path);
  if(cached&&cached.expires>Date.now())return cached.image;
  const pending=pendingImages.get(path);
  if(pending)return pending;
  const download=client.storage.from("product-images").download(path).then(({data,error})=>{
    if(error)throw error;
    return data;
  });
  pendingImages.set(path,download);
  try{
    const image=await download;
    if(image&&image.size<=2_000_000){
      for(const [key,value] of recentImages)if(value.expires<=Date.now())recentImages.delete(key);
      if(recentImages.size>=12)recentImages.delete(recentImages.keys().next().value!);
      recentImages.set(path,{image,expires:Date.now()+30000});
    }
    return image;
  }finally{pendingImages.delete(path);}
}

export async function recordCustomerSessionEvent(token: string, input: SessionEventInput) {
  if (!isCustomerToken(token)) throw new VendorAccessError("This customer link is unavailable.", 404);
  const client = getSupabaseAdmin();
  const { eventType, productId, visitorKey } = input;
  if (eventType === "design_approved") {
    const bundle = await getCollaborativeSessionBundle(token);
    if (!bundle) throw new VendorAccessError("This customer link is unavailable.", 404);
    const design = bundle.design;
    const action = approvalAction(bundle, input.metadata.version, input.expectedVersion);
    if (!design || action === "stale") throw new VendorAccessError("Review the current design before approving.", 409);
    if (action === "saved") return { requestId: input.requestId, selectionVersion: bundle.selectionVersion };
    // Reaffirm an already confirmed component using the version-locked decision
    // RPC. The complete server-built snapshot and the decision commit together.
    const { data, error } = await client.rpc("record_public_session_event", {
      p_token: token, p_request_id: input.requestId, p_type: "product_decision",
      p_product: design.lines[0].id, p_expected_version: bundle.selectionVersion,
      p_metadata: { decision: "confirmed", designApproval: { ...design, at: new Date().toISOString() } },
    });
    if (error?.code === "PT404") throw new VendorAccessError("This customer link is unavailable.", 404);
    if (error?.code === "PT409" || error?.code === "PT422") throw new VendorAccessError("Selections changed.", 409);
    assertNoError(error);
    if (!Number.isInteger(data)) throw new Error("Invalid design approval receipt");
    return { requestId: input.requestId, selectionVersion: data as number };
  }
  if (eventType === "estimate_requested") {
    const ids = requestedIds.safeParse(input.metadata.productIds);
    if (!ids.success || input.expectedVersion === undefined || productId != null) {
      throw new VendorAccessError("Check the products in your request.", 422);
    }
    const { data, error } = await client.rpc("request_session_estimate", {
      p_token: token, p_request_id: input.requestId, p_expected_version: input.expectedVersion,
      p_ids: ids.data.sort(),
    });
    if (error?.code === "PT404") throw new VendorAccessError("This session is unavailable.", 404);
    if (error?.code === "PT409" || error?.code === "PT422") throw new VendorAccessError("Review the latest selections.", 409);
    assertNoError(error);
    if (!Number.isInteger(data)) throw new Error("Missing request receipt");
    return { requestId: input.requestId, selectionVersion: data as number };
  }
  const metadata: Record<string, unknown> = visitorKey ? { visitorKey } : {};
  const compareIds = eventType === "compare_opened" || eventType === "comparison_changed"
    ? input.metadata.compareIds : undefined;
  if (eventType === "comparison_changed" && (
    !Array.isArray(compareIds) || input.expectedVersion === undefined || input.expectedVersion < 0
  )) throw new VendorAccessError("Invalid comparison update.", 422);
  if (compareIds !== undefined && (
    !Array.isArray(compareIds) || compareIds.length > 3 ||
    !compareIds.every((id) => typeof id === "string" && isUuid(id)) ||
    new Set(compareIds).size !== compareIds.length
  )) throw new VendorAccessError("Invalid comparison.", 422);

  if (eventType === "note_added") {
    const note = input.metadata.note;
    if (typeof note !== "string" || !note.trim() || note.length > 10000) {
      throw new VendorAccessError("Enter a note of up to 10,000 characters.", 422);
    }
    metadata.note = note.trim();
  }
  if (eventType === "product_shortlisted" || eventType === "discussed") {
    if (typeof input.metadata.selected !== "boolean") throw new VendorAccessError("Invalid selection.", 422);
    metadata.selected = input.metadata.selected;
  }
  if (eventType === "product_decision") {
    const parsed = customerDecisionSchema.safeParse(input.metadata.decision);
    if (!parsed.success) throw new VendorAccessError("Invalid decision.", 422);
    metadata.decision = parsed.data;
  }
  if (compareIds !== undefined) metadata.compareIds = compareIds;

  const { data, error } = await client.rpc("record_public_session_event", {
    p_token: token, p_request_id: input.requestId, p_type: eventType,
    p_product: eventType === "comparison_changed" ? null : productId ?? null,
    p_metadata: metadata, p_expected_version: input.expectedVersion ?? null,
  });
  if (error?.code === "PT404") throw new VendorAccessError("This customer link is unavailable.", 404);
  if (error?.code === "PT409") throw new VendorAccessError("Selections changed. Review the latest choices and try again.", 409);
  // Older workspaces only accept compare_opened. Validate membership and
  // version before using their comparison event, including an empty selection.
  if (eventType==="comparison_changed" && error?.code==="PT422" && Array.isArray(compareIds)) {
    const current=await readPublicSession(client,token);
    if(!current)throw new VendorAccessError("Session unavailable.",404);
    if(current.selectionVersion!==input.expectedVersion)throw new VendorAccessError("Refresh the selection.",409);
    if(compareIds.every(id=>current.productIds.includes(id))){
      const legacy=await client.rpc("record_public_session_event",{
        p_token:token,p_request_id:input.requestId,p_type:"compare_opened",p_product:null,
        p_metadata:{...metadata,comparisonEdit:true},p_expected_version:input.expectedVersion,
      });
      if(!legacy.error&&Number.isInteger(legacy.data))return {requestId:input.requestId,selectionVersion:legacy.data as number};
    }
  }
  if (error?.code === "PT422") throw new VendorAccessError("This product is no longer in the session.", 422);
  assertNoError(error);
  if (!Number.isInteger(data)) throw new Error("Invalid session mutation receipt");
  return { requestId: input.requestId, selectionVersion: data as number };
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
