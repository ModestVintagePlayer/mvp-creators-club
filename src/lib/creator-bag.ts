import { blockedForRegion, type CatalogProduct, type Region } from "./catalog";
import { giftLabel, resolveChosenVariant } from "./variants";

export const STAGE1_BAG_LIMIT_USD = 250;
export const STAGE1_BAG_MAX_ITEMS = 2;
export const STAGE1_BAG_MAX_RACQUETS = 1;

export type Stage1BagItem = {
  productId: string;
  productTitle: string;
  productImage: string | null;
  variantId: string | null;
  variantTitle: string | null;
  variantOptions: Record<string, string>;
  shopifyVariantId: string | null;
  rrpUsd: number;
};

export type Stage1BagInput = {
  productId?: string;
  variantId?: string;
};

function haystack(product: Pick<CatalogProduct, "title" | "handle" | "sport">, productType = ""): string {
  return `${productType} ${product.handle || ""} ${product.title} ${product.sport}`.toLowerCase();
}

export function isBundleProduct(product: Pick<CatalogProduct, "title" | "handle">): boolean {
  const hay = `${product.handle || ""} ${product.title}`.toLowerCase();
  return /(bundle|members'? set|glove drawer|clubhouse set|padel pair|pickleball pair|package)/.test(hay);
}

export function isRacquetItem(product: Pick<CatalogProduct, "title" | "handle" | "sport">): boolean {
  const hay = haystack(product);
  if (/(tennis bag|dopp|holdall)/.test(hay)) return false;
  return /(padel|pickleball).*(racquet|racket)|(racquet|racket).*(padel|pickleball)/.test(hay);
}

export function isHeritageBall(product: Pick<CatalogProduct, "title" | "handle">): boolean {
  const hay = `${product.handle || ""} ${product.title}`.toLowerCase();
  return /(baseball|basketball|football|soccer)/.test(hay) && !/(bag|bundle)/.test(hay);
}

export type Stage1BagCategory = "golf" | "boxing" | "racquet" | "balls" | "lifestyle";

export const STAGE1_BAG_CATEGORIES: { id: Stage1BagCategory; label: string }[] = [
  { id: "golf", label: "Golf" },
  { id: "boxing", label: "Boxing & MMA" },
  { id: "racquet", label: "Racquet Sports" },
  { id: "balls", label: "Heritage Leather Balls" },
  { id: "lifestyle", label: "Lifestyle" },
];

export function stage1BagCategory(product: CatalogProduct): Stage1BagCategory {
  if (product.sport === "golf") return "golf";
  if (product.sport === "boxing") return "boxing";
  if (isRacquetItem(product)) return "racquet";
  if (isHeritageBall(product)) return "balls";
  return "lifestyle";
}

export function defaultStage1BagCategory(sports: string[] | null | undefined): Stage1BagCategory {
  const primary = (sports || [])[0];
  if (primary === "boxing" || primary === "racquet" || primary === "lifestyle" || primary === "golf") return primary;
  return "golf";
}

export function bagBlockLabel(reason: string | null): string | null {
  if (!reason) return null;
  if (reason === "Would exceed $250 USD RRP") return "Over $250 limit";
  if (reason === "Maximum 1 racquet") return "Max 1 racquet";
  if (reason === "Bag already has 2 items") return "Bag full";
  return reason;
}

export function productRrpUsd(product: CatalogProduct, variantId?: string | null): number | null {
  const variant = variantId
    ? product.variants.find((item) => item.id === variantId || item.shopifyVariantId === variantId)
    : product.variants.find((item) => item.available) || product.variants[0];
  const value = variant?.rrpUsd ?? product.rrpUsd;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function isStage1Eligible(product: CatalogProduct): boolean {
  if (product.stage2 || isBundleProduct(product)) return false;
  const rrp = productRrpUsd(product);
  if (rrp === null || rrp <= 0 || rrp > STAGE1_BAG_LIMIT_USD) return false;
  const hay = haystack(product);
  if (product.sport === "golf") {
    if (/(glove)/.test(hay)) return /(2[\s-]?pack|2 pack)/.test(hay);
    return /(headcover|head cover|putter cover|covers set|cover set|golf cover)/.test(hay);
  }
  if (product.sport === "boxing") {
    return /(boxing glove|mma glove|bag glove)/.test(hay);
  }
  if (isRacquetItem(product)) return true;
  if (isHeritageBall(product)) return true;
  if (/(tennis bag)/.test(hay)) return true;
  if (product.sport === "lifestyle" || /(dopp|leather bag|tennis bag|jump rope)/.test(hay)) {
    return /(leather|dopp|tennis bag)/.test(hay);
  }
  return false;
}

export function bagTotalUsd(items: Stage1BagItem[]): number {
  return items.reduce((sum, item) => sum + item.rrpUsd, 0);
}

export function bagRacquetCount(items: Stage1BagItem[], catalog: CatalogProduct[]): number {
  return items.filter((item) => {
    const product = catalog.find((entry) => entry.id === item.productId);
    return product ? isRacquetItem(product) : /(padel|pickleball)/.test(item.productTitle.toLowerCase());
  }).length;
}

export function bagSummary(items: Stage1BagItem[]): string {
  const total = bagTotalUsd(items);
  return `${items.length} / ${STAGE1_BAG_MAX_ITEMS} items · $${formatUsd(total)} / $${STAGE1_BAG_LIMIT_USD} USD RRP`;
}

export function formatUsd(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function bagLabel(items: Stage1BagItem[]): string {
  if (items.length === 0) return "Stage 1 Creator Bag";
  return items.map((item) => giftLabel(item.productTitle, item.variantTitle)).join(" + ");
}

export function parseStage1Bag(raw: string | null | undefined): Stage1BagItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Stage1BagItem[];
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.productId) : [];
  } catch {
    return [];
  }
}

export function bagFromLegacy(input: {
  productId?: string | null;
  productTitle?: string | null;
  productImage?: string | null;
  variantId?: string | null;
  variantTitle?: string | null;
  variantOptions?: string | null;
  shopifyVariantId?: string | null;
  rrpUsd?: number | null;
}): Stage1BagItem[] {
  if (!input.productId || !input.productTitle) return [];
  let options: Record<string, string> = {};
  try {
    options = input.variantOptions ? (JSON.parse(input.variantOptions) as Record<string, string>) : {};
  } catch {
    options = {};
  }
  return [
    {
      productId: input.productId,
      productTitle: input.productTitle,
      productImage: input.productImage ?? null,
      variantId: input.variantId ?? null,
      variantTitle: input.variantTitle ?? null,
      variantOptions: options,
      shopifyVariantId: input.shopifyVariantId ?? null,
      rrpUsd: typeof input.rrpUsd === "number" ? input.rrpUsd : 0,
    },
  ];
}

export function resolveStage1BagItems(
  catalog: CatalogProduct[],
  inputs: Stage1BagInput[],
): { items: Stage1BagItem[]; error?: string } {
  const items: Stage1BagItem[] = [];
  for (const input of inputs) {
    const productId = (input.productId || "").trim();
    if (!productId) return { items: [], error: "Please choose Stage 1 Creator Bag items from the current catalog." };
    if (items.some((item) => item.productId === productId)) {
      return { items: [], error: "Each Stage 1 Creator Bag item can only be selected once." };
    }
    const product = catalog.find((entry) => entry.id === productId) || null;
    if (!product) return { items: [], error: "Please choose Stage 1 Creator Bag items from the current catalog." };
    if (!product.inStock) return { items: [], error: `${product.title} is currently out of stock.` };
    if (!isStage1Eligible(product)) {
      return { items: [], error: `${product.title} is not eligible for the Stage 1 Creator Bag.` };
    }
    const chosen = resolveChosenVariant(product, (input.variantId || "").trim());
    if (chosen.error || !chosen.variant) {
      return { items: [], error: chosen.error || `Please choose the hand, size, or weight for ${product.title}.` };
    }
    const rrpUsd = productRrpUsd(product, chosen.variant.id);
    if (rrpUsd === null) return { items: [], error: `USD RRP is unavailable for ${product.title}.` };
    items.push({
      productId: product.id,
      productTitle: product.title,
      productImage: product.image || null,
      variantId: chosen.variant.id,
      variantTitle: chosen.variant.title === "Default" ? null : chosen.variant.title,
      variantOptions: chosen.variant.options || {},
      shopifyVariantId: chosen.variant.shopifyVariantId ?? product.shopifyVariantId ?? null,
      rrpUsd,
    });
  }
  return { items };
}

export function validateStage1Bag(
  items: Stage1BagItem[],
  catalog: CatalogProduct[],
  country: Region,
): { ok: true; totalRrpUsd: number } | { ok: false; error: string } {
  if (items.length < 1) return { ok: false, error: "Please add at least one Stage 1 Creator Bag item." };
  if (items.length > STAGE1_BAG_MAX_ITEMS) {
    return { ok: false, error: "The Stage 1 Creator Bag can include up to 2 items." };
  }
  for (const item of items) {
    const product = catalog.find((entry) => entry.id === item.productId);
    if (!product) return { ok: false, error: "Please choose Stage 1 Creator Bag items from the current catalog." };
    if (!isStage1Eligible(product)) {
      return { ok: false, error: `${product.title} is not eligible for the Stage 1 Creator Bag.` };
    }
    if (blockedForRegion(product, country)) {
      return { ok: false, error: `${product.title} is available for US shipping only.` };
    }
  }
  const racquets = bagRacquetCount(items, catalog);
  if (racquets > STAGE1_BAG_MAX_RACQUETS) {
    return { ok: false, error: "The Stage 1 Creator Bag can include a maximum of 1 racquet." };
  }
  const totalRrpUsd = bagTotalUsd(items);
  if (totalRrpUsd > STAGE1_BAG_LIMIT_USD) {
    return { ok: false, error: "The Stage 1 Creator Bag must total US$250 RRP or under." };
  }
  return { ok: true, totalRrpUsd };
}

export function stage1AddBlockReason(
  product: CatalogProduct,
  selected: Stage1BagItem[],
  catalog: CatalogProduct[],
  country: Region,
): string | null {
  if (selected.some((item) => item.productId === product.id)) return null;
  if (!isStage1Eligible(product)) return "Not eligible for the Stage 1 Creator Bag";
  if (blockedForRegion(product, country)) return "Available for US shipping only";
  if (!product.inStock) return "Currently out of stock";
  if (selected.length >= STAGE1_BAG_MAX_ITEMS) return "Bag already has 2 items";
  if (isRacquetItem(product) && bagRacquetCount(selected, catalog) >= STAGE1_BAG_MAX_RACQUETS) {
    return "Maximum 1 racquet";
  }
  const rrp = productRrpUsd(product);
  if (rrp === null) return "USD RRP unavailable";
  if (bagTotalUsd(selected) + rrp > STAGE1_BAG_LIMIT_USD) return "Would exceed $250 USD RRP";
  return null;
}
