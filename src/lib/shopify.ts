import { FALLBACK_CATALOG, type CatalogProduct, isStage2Product, isUsOnlyProduct, sportFromShopify } from "./catalog";

const API_VERSION = "2026-10";

type ShopifyProductNode = {
  id: string;
  title: string;
  handle: string;
  status: string;
  totalInventory: number | null;
  productType: string;
  tags: string[];
  featuredMedia?: { preview?: { image?: { url?: string; altText?: string | null } | null } | null } | null;
  options?: { name: string; values: string[] }[];
  variants: {
    nodes: {
      id: string;
      title: string;
      sku: string | null;
      inventoryQuantity: number | null;
      availableForSale: boolean;
      selectedOptions?: { name: string; value: string }[];
      price?: string | null;
      compareAtPrice?: string | null;
    }[];
  };
};

const TOKEN_REFRESH_SKEW_MS = 5 * 60 * 1000;
const DEFAULT_TOKEN_EXPIRES_IN_S = 86400;

type CachedShopifyToken = {
  accessToken: string;
  expiresAt: number;
};

const shopifyTokenCache = globalThis as unknown as {
  mvpShopifyToken?: CachedShopifyToken;
  mvpShopifyTokenInflight?: Promise<string>;
};

function shopifyStoreDomain(): string {
  return process.env.SHOPIFY_STORE_DOMAIN?.trim() || "";
}

function shopifyAdminAccessToken(): string {
  return process.env.SHOPIFY_ADMIN_ACCESS_TOKEN?.trim() || "";
}

function shopifyClientId(): string {
  return process.env.SHOPIFY_CLIENT_ID?.trim() || "";
}

function shopifyClientSecret(): string {
  return process.env.SHOPIFY_CLIENT_SECRET?.trim() || "";
}

function usingClientCredentials(): boolean {
  return !shopifyAdminAccessToken() && Boolean(shopifyClientId() && shopifyClientSecret());
}

export function isShopifyConfigured(): boolean {
  if (!shopifyStoreDomain()) return false;
  if (shopifyAdminAccessToken()) return true;
  return Boolean(shopifyClientId() && shopifyClientSecret());
}

export function shopifyConfigured(): boolean {
  return isShopifyConfigured();
}

export const GIFT_FULFILLMENT_QUERY = `query GiftOrderFulfillment($id: ID!) {
  order(id: $id) {
    id
    name
    displayFulfillmentStatus
    cancelledAt
    fulfillments {
      id
      status
      displayStatus
      createdAt
      inTransitAt
      estimatedDeliveryAt
      deliveredAt
      trackingInfo {
        company
        number
        url
      }
    }
  }
}`;

export async function fetchGiftOrderFulfillment(orderId: string): Promise<{
  displayFulfillmentStatus?: string | null;
  cancelledAt?: string | null;
  fulfillments?: {
    id?: string | null;
    status?: string | null;
    displayStatus?: string | null;
    createdAt?: string | null;
    inTransitAt?: string | null;
    estimatedDeliveryAt?: string | null;
    deliveredAt?: string | null;
    trackingInfo?: { company?: string | null; number?: string | null; url?: string | null }[] | null;
  }[] | null;
} | null> {
  if (!shopifyConfigured() || !orderId) return null;
  const data = await adminGraphql<{
    order: {
      displayFulfillmentStatus?: string | null;
      cancelledAt?: string | null;
      fulfillments?: {
        id?: string | null;
        status?: string | null;
        displayStatus?: string | null;
        createdAt?: string | null;
        inTransitAt?: string | null;
        estimatedDeliveryAt?: string | null;
        deliveredAt?: string | null;
        trackingInfo?: { company?: string | null; number?: string | null; url?: string | null }[] | null;
      }[] | null;
    } | null;
  }>(GIFT_FULFILLMENT_QUERY, { id: orderId });
  return data.order;
}

function shopDomain(): string {
  return shopifyStoreDomain().replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function clearShopifyAccessTokenCache(): void {
  shopifyTokenCache.mvpShopifyToken = undefined;
}

async function requestClientCredentialsToken(): Promise<string> {
  const domain = shopDomain();
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: shopifyClientId(),
    client_secret: shopifyClientSecret(),
  });
  const response = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!response.ok) {
    throw new Error(`Shopify token request returned ${response.status}`);
  }
  const payload = (await response.json()) as { access_token?: string; expires_in?: number | string };
  const accessToken = payload.access_token?.trim() || "";
  if (!accessToken) {
    throw new Error("Shopify token request returned no access_token");
  }
  const expiresInRaw = Number(payload.expires_in);
  const expiresIn = Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? expiresInRaw : DEFAULT_TOKEN_EXPIRES_IN_S;
  shopifyTokenCache.mvpShopifyToken = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return accessToken;
}

export async function getShopifyAccessToken(): Promise<string> {
  const staticToken = shopifyAdminAccessToken();
  if (staticToken) return staticToken;

  if (!shopifyClientId() || !shopifyClientSecret()) {
    throw new Error("Shopify is not configured");
  }

  const cached = shopifyTokenCache.mvpShopifyToken;
  if (cached && cached.expiresAt - Date.now() > TOKEN_REFRESH_SKEW_MS) {
    return cached.accessToken;
  }

  if (shopifyTokenCache.mvpShopifyTokenInflight) {
    return shopifyTokenCache.mvpShopifyTokenInflight;
  }

  shopifyTokenCache.mvpShopifyTokenInflight = requestClientCredentialsToken().finally(() => {
    shopifyTokenCache.mvpShopifyTokenInflight = undefined;
  });
  return shopifyTokenCache.mvpShopifyTokenInflight;
}

async function shopifyAdminFetch(
  query: string,
  variables?: Record<string, unknown>,
  retried = false,
): Promise<Response> {
  const domain = shopDomain();
  const token = await getShopifyAccessToken();
  const response = await fetch(`https://${domain}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-shopify-access-token": token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (response.status === 401 && usingClientCredentials() && !retried) {
    clearShopifyAccessTokenCache();
    return shopifyAdminFetch(query, variables, true);
  }
  return response;
}

async function adminGraphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await shopifyAdminFetch(query, variables);
  if (!response.ok) {
    throw new Error(`Shopify Admin API returned ${response.status}`);
  }
  const payload = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join("; "));
  }
  if (!payload.data) throw new Error("Shopify Admin API returned no data");
  return payload.data;
}

type CatalogResult = { products: CatalogProduct[]; source: "shopify" | "catalog"; note: string };

const CATALOG_TTL_MS = 5 * 60 * 1000;
const catalogCache = globalThis as unknown as {
  mvpCatalog?: { at: number; value: CatalogResult };
  mvpCatalogInflight?: Promise<CatalogResult>;
};

export async function loadCatalog(): Promise<CatalogResult> {
  const cached = catalogCache.mvpCatalog;
  if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached.value;
  if (catalogCache.mvpCatalogInflight) return catalogCache.mvpCatalogInflight;

  catalogCache.mvpCatalogInflight = loadCatalogUncached()
    .then((value) => {
      catalogCache.mvpCatalog = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      catalogCache.mvpCatalogInflight = undefined;
    });
  return catalogCache.mvpCatalogInflight;
}

async function loadCatalogUncached(): Promise<CatalogResult> {
  if (!shopifyConfigured()) {
    return {
      products: FALLBACK_CATALOG,
      source: "catalog",
      note: "Showing sample MVP catalog pieces. Live Shopify stock appears here once the store is connected.",
    };
  }
  try {
    const products = await fetchLiveProducts();
    if (products.length === 0) {
      return {
        products: FALLBACK_CATALOG,
        source: "catalog",
        note: "Showing sample MVP catalog pieces while live Shopify stock is unavailable.",
      };
    }
    return {
      products,
      source: "shopify",
      note: "Live products, images, and stock from the Modest Vintage Player Shopify catalog.",
    };
  } catch {
    return {
      products: FALLBACK_CATALOG,
      source: "catalog",
      note: "Showing sample MVP catalog pieces while live Shopify stock is unavailable.",
    };
  }
}

async function fetchLiveProducts(): Promise<CatalogProduct[]> {
  const out: CatalogProduct[] = [];
  let after: string | null = null;
  for (let page = 0; page < 8; page += 1) {
    const data: {
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: ShopifyProductNode[];
      };
    } = await adminGraphql(
      `query CatalogPage($first: Int!, $after: String) {
        products(first: $first, after: $after, query: "status:active") {
          pageInfo { hasNextPage endCursor }
          nodes {
            id title handle status totalInventory productType tags
            featuredMedia { preview { image { url altText } } }
            options(first: 5) { name values }
            variants(first: 50) { nodes { id title sku inventoryQuantity availableForSale price compareAtPrice selectedOptions { name value } } }
          }
        }
      }`,
      { first: 50, after },
    );
    for (const node of data.products.nodes) {
      const sport = sportFromShopify(node.productType || "", node.tags || [], node.title);
      if (!sport) continue;
      const variants = node.variants.nodes.map((variant) => ({
        id: variant.id,
        title: variant.title === "Default Title" ? "Default" : variant.title,
        options: Object.fromEntries((variant.selectedOptions || []).map((option) => [option.name, option.value])),
        available: variant.availableForSale,
        shopifyVariantId: variant.id,
        rrpUsd: moneyAmount(variant.price),
      }));
      const variant = variants.find((item) => item.available) || variants[0];
      if (!variant) continue;
      const image = node.featuredMedia?.preview?.image?.url || fallbackImageForHandle(node.handle) || "";
      if (!image) continue;
      const inventory = typeof node.totalInventory === "number" ? node.totalInventory : null;
      const inStock = variants.some((item) => item.available) && (inventory === null || inventory > 0);
      if (!inStock) continue;
      out.push({
        id: node.handle,
        title: node.title,
        sport,
        stage2: isStage2Product(node.productType || "", node.title),
        usOnly: isUsOnlyProduct(sport, node.productType || "", node.title),
        image,
        handle: node.handle,
        shopifyProductId: node.id,
        shopifyVariantId: variant.shopifyVariantId,
        inStock,
        inventory,
        source: "shopify",
        rrpUsd: variant.rrpUsd ?? null,
        options: (node.options || []).map((option) => ({ name: option.name, values: option.values || [] })),
        variants,
      });
    }
    if (!data.products.pageInfo.hasNextPage) break;
    after = data.products.pageInfo.endCursor;
  }
  return out;
}

function moneyAmount(value: string | null | undefined): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function fallbackImageForHandle(handle: string): string | null {
  const match = FALLBACK_CATALOG.find((p) => p.handle === handle);
  return match?.image ?? null;
}

export async function resolveProduct(productId: string): Promise<CatalogProduct | null> {
  const catalog = await loadCatalog();
  return catalog.products.find((p) => p.id === productId) ?? FALLBACK_CATALOG.find((p) => p.id === productId) ?? null;
}

export type GiftShippingAddress = {
  firstName: string;
  lastName: string;
  address1: string;
  address2?: string;
  city: string;
  province?: string;
  zip: string;
  countryCode: string;
  phone?: string;
};

export type GiftOrderLine = {
  variantId?: string | null;
  product: CatalogProduct;
  quantity?: number;
};

function mailingAddress(input: {
  name: string;
  address: string;
  country: string;
  shipping?: GiftShippingAddress | null;
}) {
  if (input.shipping) {
    return {
      firstName: input.shipping.firstName,
      lastName: input.shipping.lastName,
      address1: input.shipping.address1,
      address2: input.shipping.address2 || undefined,
      city: input.shipping.city,
      provinceCode: input.shipping.province || undefined,
      zip: input.shipping.zip,
      countryCode: input.shipping.countryCode,
      phone: input.shipping.phone || undefined,
    };
  }
  const [firstName, ...rest] = input.name.split(" ");
  const lastName = rest.join(" ") || firstName;
  return {
    firstName,
    lastName,
    address1: input.address,
    countryCode: input.country,
  };
}

export class GiftOrderIncompleteError extends Error {
  draftId: string;
  constructor(message: string, draftId: string) {
    super(message);
    this.name = "GiftOrderIncompleteError";
    this.draftId = draftId;
  }
}

function productionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.RENDER === "true" || Boolean(process.env.CURSOR_APP_ID?.trim());
}

function shopifyCreatorTag(prefix: string, raw: string): string {
  let value = raw.replace(/,/g, "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.includes("/")) {
    const path = value.replace(/^https?:\/\//i, "").split("?")[0].split("#")[0];
    const parts = path.split("/").map((part) => part.trim()).filter(Boolean);
    value = parts[parts.length - 1] || value;
  }
  value = value.replace(/^@/, "").replace(/,/g, "").trim();
  if (!value) return "";
  return `${prefix}${value}`.slice(0, 40);
}

export function isTestCreatorEmail(email: string): boolean {
  const allowed = (process.env.TEST_CREATOR_EMAILS || "josh+test@themvp.co.nz")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

async function shopCurrencyCode(): Promise<string> {
  try {
    const data = await adminGraphql<{ shop: { currencyCode: string } }>(`query ShopCurrency { shop { currencyCode } }`);
    return data.shop.currencyCode || "USD";
  } catch {
    return "USD";
  }
}

async function fetchDraftOrderState(draftId: string): Promise<{ orderId: string; orderName: string } | null> {
  const data = await adminGraphql<{
    draftOrder: { id: string; name: string; order: { id: string; name: string } | null } | null;
  }>(
    `query GiftDraftState($id: ID!) {
      draftOrder(id: $id) {
        id
        name
        order { id name }
      }
    }`,
    { id: draftId },
  );
  const order = data.draftOrder?.order;
  if (!order?.id || !order.name) return null;
  return { orderId: order.id, orderName: order.name };
}

async function attemptCompleteDraft(draftId: string): Promise<{ orderId: string; orderName: string } | null> {
  const data = await adminGraphql<{
    draftOrderComplete: {
      draftOrder: { id: string; name: string; order: { id: string; name: string } | null } | null;
      userErrors: { field: string[] | null; message: string }[];
    };
  }>(
    `mutation CompleteGiftDraft($id: ID!) {
      draftOrderComplete(id: $id) {
        draftOrder {
          id
          name
          order { id name }
        }
        userErrors { field message }
      }
    }`,
    { id: draftId },
  );
  const order = data.draftOrderComplete.draftOrder?.order;
  if (order?.id && order.name) return { orderId: order.id, orderName: order.name };
  const errors = data.draftOrderComplete.userErrors;
  if (errors.length) {
    console.error("Shopify draftOrderComplete failed:", errors.map((error) => error.message).join("; "));
  }
  return fetchDraftOrderState(draftId);
}

export async function completeGiftDraftOrder(draftId: string): Promise<{ orderId: string; orderName: string }> {
  const existing = await fetchDraftOrderState(draftId).catch(() => null);
  if (existing) return existing;

  try {
    const first = await attemptCompleteDraft(draftId);
    if (first) return first;
  } catch (error) {
    console.error("Shopify draftOrderComplete failed:", error instanceof Error ? error.message : error);
    const recovered = await fetchDraftOrderState(draftId).catch(() => null);
    if (recovered) return recovered;
  }

  try {
    const retry = await attemptCompleteDraft(draftId);
    if (retry) return retry;
  } catch (error) {
    console.error("Shopify draftOrderComplete retry failed:", error instanceof Error ? error.message : error);
    const recovered = await fetchDraftOrderState(draftId).catch(() => null);
    if (recovered) return recovered;
  }

  throw new GiftOrderIncompleteError(
    "The Shopify gift order is still a draft and was not confirmed. MVP has been notified.",
    draftId,
  );
}

export async function createGiftDraftOrder(input: {
  email: string;
  name: string;
  address: string;
  country: string;
  product: CatalogProduct;
  variantId?: string | null;
  lineItems?: GiftOrderLine[];
  shipping?: GiftShippingAddress | null;
  stage?: "s1" | "s2";
  note: string;
  handle?: string | null;
  existingDraftId?: string | null;
  adminApproved?: true;
  creatorApproved?: true;
}): Promise<{ ref: string; draftId: string | null; orderId: string | null; mode: "shopify" | "preview" }> {
  if (input.adminApproved !== true && input.creatorApproved !== true) {
    throw new Error("Gift orders can only be created for approved MVP Creators Club members.");
  }
  const requestedLines =
    input.lineItems && input.lineItems.length > 0
      ? input.lineItems
      : [{ variantId: input.variantId, product: input.product, quantity: 1 }];
  const lineItems = requestedLines.map((line) => ({
    variantId: line.variantId || line.product.shopifyVariantId || "",
    quantity: Math.max(1, Math.floor(line.quantity || 1)),
    appliedDiscount: {
      title: "MVP Creators Club gift",
      value: 100,
      valueType: "PERCENTAGE",
    },
  }));
  const missingVariant = lineItems.some((line) => !line.variantId);
  if (!shopifyConfigured() || missingVariant) {
    if (productionRuntime() || shopifyConfigured()) {
      throw new Error(
        missingVariant
          ? "This gift cannot be placed because a Shopify variant ID is missing for one or more items."
          : "Shopify is not configured, so this gift order cannot be placed.",
      );
    }
    const ref = `MVP-PREVIEW-${Date.now().toString().slice(-6)}`;
    return { ref, draftId: null, orderId: null, mode: "preview" };
  }

  const handle = (input.handle || "").trim();
  const stageTag = input.stage === "s2" ? "stage-2" : "stage-1";
  const tags = ["VIP", "MVP Creators Club", "Creator Gift", stageTag];
  const nameTag = shopifyCreatorTag("creator-name:", input.name);
  if (nameTag) tags.push(nameTag);
  const handleTag = shopifyCreatorTag("creator:", handle);
  if (handleTag) tags.push(handleTag);
  const testOrder = isTestCreatorEmail(input.email);
  if (testOrder) tags.push("TEST ORDER - DO NOT SHIP");
  const noteBase = input.note.includes("MVP Creators Club")
    ? input.note
    : `MVP Creators Club · ${input.note}`;
  const noteWithName = input.name && !noteBase.includes(input.name) ? `${noteBase} · ${input.name}` : noteBase;
  const noteWithCreator = handle && !noteWithName.includes(handle) ? `${noteWithName} · ${handle}` : noteWithName;
  const note = testOrder ? `TEST ORDER - DO NOT SHIP · ${noteWithCreator}` : noteWithCreator;

  let draftId = input.existingDraftId || "";
  if (!draftId) {
    const currencyCode = await shopCurrencyCode();
    const data = await adminGraphql<{
      draftOrderCreate: {
        draftOrder: { id: string; name: string } | null;
        userErrors: { field: string[] | null; message: string }[];
      };
    }>(
      `mutation CreateGiftDraft($input: DraftOrderInput!) {
        draftOrderCreate(input: $input) {
          draftOrder { id name }
          userErrors { field message }
        }
      }`,
      {
        input: {
          email: input.email,
          note,
          tags,
          shippingAddress: mailingAddress(input),
          shippingLine: {
            title: "Free VIP Shipping",
            priceWithCurrency: { amount: "0.00", currencyCode },
          },
          lineItems,
        },
      },
    );
    const errors = data.draftOrderCreate.userErrors;
    if (errors.length || !data.draftOrderCreate.draftOrder) {
      throw new Error(errors.map((e) => e.message).join("; ") || "Shopify draft order was not created");
    }
    draftId = data.draftOrderCreate.draftOrder.id;
  }

  const completed = await completeGiftDraftOrder(draftId);
  return {
    ref: completed.orderName,
    draftId,
    orderId: completed.orderId,
    mode: "shopify",
  };
}

export async function createShopifyDiscountCode(input: {
  code: string;
  title: string;
}): Promise<{ id: string; code: string }> {
  const existing = await findDiscountByCode(input.code);
  if (existing) return existing;

  const data = await adminGraphql<{
    discountCodeBasicCreate: {
      codeDiscountNode: { id: string } | null;
      userErrors: { field: string[] | null; message: string }[];
    };
  }>(
    `mutation CreateCreatorDiscount($basicCodeDiscount: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
        codeDiscountNode { id }
        userErrors { field message }
      }
    }`,
    {
      basicCodeDiscount: {
        title: input.title,
        code: input.code,
        startsAt: new Date().toISOString(),
        context: { all: "ALL" },
        customerGets: {
          value: { percentage: 0.1 },
          items: { all: true },
        },
        appliesOncePerCustomer: false,
      },
    },
  );
  const errors = data.discountCodeBasicCreate.userErrors;
  if (errors.length || !data.discountCodeBasicCreate.codeDiscountNode) {
    const again = await findDiscountByCode(input.code);
    if (again) return again;
    throw new Error(errors.map((e) => e.message).join("; ") || "Shopify discount code was not created");
  }
  return { id: data.discountCodeBasicCreate.codeDiscountNode.id, code: input.code };
}

async function findDiscountByCode(code: string): Promise<{ id: string; code: string } | null> {
  const data = await adminGraphql<{
    codeDiscountNodeByCode: { id: string } | null;
  }>(
    `query DiscountByCode($code: String!) {
      codeDiscountNodeByCode(code: $code) { id }
    }`,
    { code },
  );
  if (!data.codeDiscountNodeByCode?.id) return null;
  return { id: data.codeDiscountNodeByCode.id, code };
}

export async function deactivateShopifyDiscountCode(id: string): Promise<void> {
  if (!shopifyConfigured() || !id) return;
  const data = await adminGraphql<{
    discountCodeDeactivate: {
      userErrors: { field: string[] | null; message: string }[];
    };
  }>(
    `mutation DeactivateCreatorDiscount($id: ID!) {
      discountCodeDeactivate(id: $id) {
        userErrors { field message }
      }
    }`,
    { id },
  );
  const errors = data.discountCodeDeactivate.userErrors;
  if (errors.length) {
    throw new Error(errors.map((e) => e.message).join("; "));
  }
}

export type ShopifyOrderSnapshot = {
  id: string;
  name: string;
  createdAt: string;
  cancelledAt: string | null;
  email: string | null;
  tags: string[];
  discountCodes: string[];
  landingPageUrl: string | null;
  customAttributes: { key: string; value: string | null }[];
  financialStatus: string | null;
  taxesIncluded: boolean;
  currentSubtotal: string;
  currentTax: string;
  currency: string;
};

const ORDER_FIELDS = `
  id
  name
  createdAt
  cancelledAt
  email
  tags
  discountCodes
  landingPageUrl
  customAttributes { key value }
  displayFinancialStatus
  taxesIncluded
  currentSubtotalPriceSet { shopMoney { amount currencyCode } }
  currentTotalTaxSet { shopMoney { amount currencyCode } }
`;

function mapOrderNode(node: {
  id: string;
  name: string;
  createdAt: string;
  cancelledAt: string | null;
  email: string | null;
  tags: string[];
  discountCodes: string[];
  landingPageUrl: string | null;
  customAttributes: { key: string; value: string | null }[];
  displayFinancialStatus: string | null;
  taxesIncluded: boolean;
  currentSubtotalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  currentTotalTaxSet: { shopMoney: { amount: string; currencyCode: string } };
}): ShopifyOrderSnapshot {
  return {
    id: node.id,
    name: node.name,
    createdAt: node.createdAt,
    cancelledAt: node.cancelledAt,
    email: node.email,
    tags: node.tags || [],
    discountCodes: node.discountCodes || [],
    landingPageUrl: node.landingPageUrl,
    customAttributes: node.customAttributes || [],
    financialStatus: node.displayFinancialStatus,
    taxesIncluded: Boolean(node.taxesIncluded),
    currentSubtotal: node.currentSubtotalPriceSet.shopMoney.amount,
    currentTax: node.currentTotalTaxSet.shopMoney.amount,
    currency: node.currentSubtotalPriceSet.shopMoney.currencyCode || "USD",
  };
}

export async function fetchRecentShopifyOrders(sinceIso: string): Promise<ShopifyOrderSnapshot[]> {
  if (!shopifyConfigured()) return [];
  const out: ShopifyOrderSnapshot[] = [];
  let after: string | null = null;
  for (let page = 0; page < 10; page += 1) {
    const data: {
      orders: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: Parameters<typeof mapOrderNode>[0][];
      };
    } = await adminGraphql(
      `query RecentAffiliateOrders($first: Int!, $after: String, $query: String) {
        orders(first: $first, after: $after, query: $query, sortKey: CREATED_AT, reverse: true) {
          pageInfo { hasNextPage endCursor }
          nodes { ${ORDER_FIELDS} }
        }
      }`,
      { first: 50, after, query: `created_at:>=${sinceIso.slice(0, 10)}` },
    );
    for (const node of data.orders.nodes) out.push(mapOrderNode(node));
    if (!data.orders.pageInfo.hasNextPage) break;
    after = data.orders.pageInfo.endCursor;
  }
  return out;
}

export async function fetchShopifyOrder(orderId: string): Promise<ShopifyOrderSnapshot | null> {
  if (!shopifyConfigured()) return null;
  const gid = orderId.startsWith("gid://") ? orderId : `gid://shopify/Order/${orderId}`;
  const data = await adminGraphql<{ order: Parameters<typeof mapOrderNode>[0] | null }>(
    `query AffiliateOrder($id: ID!) {
      order(id: $id) { ${ORDER_FIELDS} }
    }`,
    { id: gid },
  );
  return data.order ? mapOrderNode(data.order) : null;
}
