export type Sport = "golf" | "boxing" | "racquet" | "lifestyle";
export type Region = "US" | "CA" | "AU";

export type CatalogOption = {
  name: string;
  values: string[];
};

export type CatalogVariant = {
  id: string;
  title: string;
  options: Record<string, string>;
  available: boolean;
  shopifyVariantId?: string;
  rrpUsd?: number | null;
};

export type CatalogProduct = {
  id: string;
  title: string;
  sport: Sport;
  stage2: boolean;
  usOnly: boolean;
  image: string;
  handle?: string;
  shopifyProductId?: string;
  shopifyVariantId?: string;
  inStock: boolean;
  inventory: number | null;
  source: "shopify" | "catalog";
  rrpUsd: number | null;
  options: CatalogOption[];
  variants: CatalogVariant[];
};

export const SPORT_NAMES: Record<Sport, string> = {
  golf: "Golf",
  boxing: "Boxing & MMA",
  racquet: "Racquet Sports",
  lifestyle: "Lifestyle",
};

export const REGION_NAMES: Record<Region, string> = {
  US: "United States (USA)",
  CA: "Canada (CA)",
  AU: "Australia (AU)",
};

export const ALLOWED_COUNTRIES: Region[] = ["US", "AU", "CA"];

export const FALLBACK_CATALOG: CatalogProduct[] = [
  item("golf-wool-knit-covers-set-cream-brown", "Cream / Brown Wool Knit Golf Covers Set", "golf", false, false, "wool-knit-golf-covers-set-cream-brown", 79),
  item("golf-leather-covers-set-cream-brown", "Cream / Brown Leather Golf Covers Set", "golf", false, false, "leather-golf-covers-brown-cream", 139),
  item("golf-houndstooth-putter-cover-blade", "Houndstooth Golf Putter Cover (Blade)", "golf", false, false, "houndstooth-golf-putter-cover-blade", 42),
  item("golf-heritage-leather-scorecard-holder", "Heritage Leather Golf Scorecard Holder", "golf", false, false, "heritage-leather-golf-scorecard-holder", 58),
  sized(
    item("golf-pro-cream-cabretta-gloves", "PRO Cream Cabretta Leather Golf Gloves (2 Pack)", "golf", false, false, "pro-cream-cabretta-leather-golf-gloves-2-pack", 65),
    [
      { name: "Style", values: ["L/H Glove for Right-Handed Players", "R/H Glove for Left-Handed Players"] },
      { name: "Size", values: ["Womens Small", "Mens Medium", "Mens Large", "Mens XL", "Womens Medium"] },
    ],
    [
      { values: ["L/H Glove for Right-Handed Players", "Womens Small"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens Medium"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens Large"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens XL"], available: true },
      { values: ["R/H Glove for Left-Handed Players", "Womens Medium"], available: false },
      { values: ["R/H Glove for Left-Handed Players", "Mens Medium"], available: false },
      { values: ["R/H Glove for Left-Handed Players", "Mens Large"], available: false },
      { values: ["R/H Glove for Left-Handed Players", "Mens XL"], available: false },
    ],
  ),
  sized(
    item("golf-elite-cream-brown-cabretta-gloves", "ELITE Cabretta Leather Golf Gloves - Cream & Brown (2 Pack)", "golf", false, false, "pro-cabretta-leather-golf-gloves-cream-brown-2-pack", 65),
    [
      { name: "Style", values: ["L/H Glove for Right-Handed Players", "R/H Glove for Left-Handed Players"] },
      { name: "Size", values: ["Womens Small", "Mens Medium", "Mens Large", "Mens XL"] },
    ],
    [
      { values: ["L/H Glove for Right-Handed Players", "Womens Small"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens Medium"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens Large"], available: true },
      { values: ["L/H Glove for Right-Handed Players", "Mens XL"], available: true },
      { values: ["R/H Glove for Left-Handed Players", "Mens Medium"], available: true },
      { values: ["R/H Glove for Left-Handed Players", "Mens Large"], available: false },
      { values: ["R/H Glove for Left-Handed Players", "Mens XL"], available: false },
    ],
  ),
  item("golf-cream-canvas-leather-stand-bag", "Cream Canvas / Leather Golf Bag, Stand", "golf", true, false, undefined, 385),
  item("golf-heritage-brown-leather-cart-bag", "Heritage Brown Leather Golf Bag, Cart", "golf", true, false, "heritage-brown-leather-golf-bag-cart", 1199),
  sized(
    item("box-pro-heritage-brown-boxing-gloves-strap-up", "PRO Heritage Brown Leather Boxing Gloves (Strap Up)", "boxing", false, false, "mvp-heritage-boxing-gloves-strap-up", 120),
    [
      { name: "Weight (oz)", values: ["12oz", "14oz", "16oz"] },
      { name: "Hand Size", values: ["Small / Medium", "Large / XL"] },
    ],
    [
      { values: ["12oz", "Small / Medium"], available: true },
      { values: ["12oz", "Large / XL"], available: true },
      { values: ["14oz", "Small / Medium"], available: true },
      { values: ["14oz", "Large / XL"], available: true },
      { values: ["16oz", "Small / Medium"], available: false },
      { values: ["16oz", "Large / XL"], available: true },
    ],
  ),
  sized(
    item("box-pro-cream-brown-boxing-gloves-strap-up", "PRO Cream / Brown Leather Boxing Gloves (Strap Up)", "boxing", false, false, "cream-leather-boxing-gloves-brown-strap", 120),
    [
      { name: "Weight (oz)", values: ["12oz", "14oz", "16oz"] },
      { name: "Hand Size", values: ["(S/M)", "(L-XL)"] },
    ],
    [
      { values: ["12oz", "(S/M)"], available: true },
      { values: ["12oz", "(L-XL)"], available: true },
      { values: ["14oz", "(S/M)"], available: true },
      { values: ["14oz", "(L-XL)"], available: true },
      { values: ["16oz", "(S/M)"], available: true },
      { values: ["16oz", "(L-XL)"], available: true },
    ],
  ),
  sized(
    item("box-pro-purist-mma-gloves", "PRO Cream / Brown 'Purist' Leather MMA Gloves", "boxing", false, true, "pro-cream-brown-mma-gloves-the-purist", 85),
    [{ name: "Hand Size", values: ["Small / Medium", "Large / XL"] }],
    [
      { values: ["Small / Medium"], available: true },
      { values: ["Large / XL"], available: true },
    ],
  ),
  sized(
    item("box-pro-heritage-brown-mma-gloves", "PRO Heritage Brown Leather MMA Gloves", "boxing", false, true, "heritage-leather-mma-gloves-strap-up", 81),
    [{ name: "Hand Size", values: ["Small / Medium", "Large / XL"] }],
    [
      { values: ["Small / Medium"], available: true },
      { values: ["Large / XL"], available: true },
    ],
  ),
  sized(
    item("box-pro-boxing-hand-wraps-cream", "PRO Cream Boxing & MMA Hand Wraps (2-Pack)", "boxing", false, false, "pro-boxing-hand-wraps-2-pack-natural", 28),
    [
      { name: "Size", values: ['120"', '180"'] },
      { name: "Color", values: ["Cream"] },
    ],
    [
      { values: ['120"', "Cream"], available: true },
      { values: ['180"', "Cream"], available: false },
    ],
  ),
  sized(
    item("box-pro-heritage-brown-bag-gloves", "PRO Heritage Brown Leather Bag Gloves", "boxing", false, false, "heritage-leather-bag-gloves", 85),
    [{ name: "Hand Size", values: ["Small / Medium", "Large / XL"] }],
    [
      { values: ["Small / Medium"], available: true },
      { values: ["Large / XL"], available: false },
    ],
  ),
  sized(
    item("box-retro-heritage-brown-heavy-punching-bag", "RETRO Heritage Brown Leather Heavy Punching Bag", "boxing", true, false, "mvp-boxing-bag", 315),
    [{ name: "Heritage Brown Leather Heavy Bag", values: ["3 Foot (90cm)", "4 Foot (122cm)", "5 Foot (150cm)", "6 Foot (180cm)"] }],
    [
      { values: ["3 Foot (90cm)"], available: true },
      { values: ["4 Foot (122cm)"], available: true },
      { values: ["5 Foot (150cm)"], available: true },
      { values: ["6 Foot (180cm)"], available: false },
    ],
  ),
  sized(
    item("box-retro-cream-brown-heavy-punching-bag", "RETRO Cream / Brown Leather Heavy Punching Bag", "boxing", true, false, "mvp-legacy-heavy-punching-bag", 315),
    [{ name: "Cream/Brown Leather Heavy Bag", values: ["3 Foot (90cm) *2x Week Lead Time*", "4 Foot (122cm)", "5 Foot (150cm)"] }],
    [
      { values: ["3 Foot (90cm) *2x Week Lead Time*"], available: true },
      { values: ["4 Foot (122cm)"], available: true },
      { values: ["5 Foot (150cm)"], available: true },
    ],
  ),
  item("box-heritage-brown-uppercut-bag", "Heritage Brown Leather Uppercut Bag", "boxing", true, false, "heritage-brown-leather-uppercut-bag-un-filled", 385),
  item("rac-pro-heritage-pickleball-racquet", "PRO Heritage Pickleball Racquet", "racquet", false, true, "pro-heritage-pickleball-racquet", 125),
  item("rac-pro-cream-brown-pickleball-racquet", "PRO Cream / Brown Pickleball Racquet", "racquet", false, true, "pro-cream-brown-pickleball-racquet", 125),
  item("rac-pro-heritage-padel-racquet", "PRO Heritage Padel Racquet", "racquet", false, true, "pro-heritage-padel-racquet", 195),
  item("rac-pro-cream-brown-padel-racquet", "PRO Cream / Brown Padel Racquet", "racquet", false, true, "pro-cream-brown-padel-racquet", 195),
  item("life-retro-heritage-brown-football", "RETRO Heritage Brown Leather Football", "lifestyle", false, false, "mvp-heritage-football", 85),
  item("life-retro-heritage-brown-soccer-ball", "RETRO Heritage Brown Leather Soccer Ball", "lifestyle", false, false, "mvp-soccer-ball", 85),
  item("life-cream-brown-basketball", "Cream / Brown Leather Basketball", "lifestyle", false, false, "cream-brown-leather-basketball", 81),
  item("life-houndstooth-basketball-gold", "Houndstooth Leather Basketball (Gold)", "lifestyle", false, false, "houndstooth-leather-basketball-gold", 81),
  item("life-retro-heritage-brown-baseball", "RETRO Heritage Brown Leather Baseball, White Stitch", "lifestyle", false, false, "mvp-leather-baseball", 45),
  item("life-heritage-brown-dopp-bag", "Heritage Brown Leather Dopp Bag", "lifestyle", false, false, "heritage-brown-leather-dopp-bag", 112),
  {
    ...item("life-heritage-leather-tennis-bag", "RETRO Heritage Leather Tennis Bag", "lifestyle", false, false, "heritage-leather-tennis-bag", 210),
    image: "/assets/pack/life-heritage-brown-dopp-bag.jpg",
  },
];

function item(
  id: string,
  title: string,
  sport: Sport,
  stage2: boolean,
  usOnly: boolean,
  handle?: string,
  rrpUsd?: number,
): CatalogProduct {
  return {
    id,
    title,
    sport,
    stage2,
    usOnly,
    image: `/assets/pack/${id}.jpg`,
    handle,
    inStock: true,
    inventory: null,
    source: "catalog",
    rrpUsd: typeof rrpUsd === "number" ? rrpUsd : null,
    options: [],
    variants: [{ id: `${id}:default`, title: "Default", options: {}, available: true, rrpUsd: typeof rrpUsd === "number" ? rrpUsd : null }],
  };
}

function sized(
  product: CatalogProduct,
  options: CatalogOption[],
  rows: { values: string[]; available: boolean }[],
): CatalogProduct {
  const variants = rows.map((row) => {
    const chosen: Record<string, string> = {};
    options.forEach((option, index) => {
      chosen[option.name] = row.values[index];
    });
    const title = options
      .filter((option) => option.values.length > 1)
      .map((option) => chosen[option.name])
      .join(" / ");
    return {
      id: `${product.id}::${title}`,
      title,
      options: chosen,
      available: row.available,
      rrpUsd: product.rrpUsd,
    };
  });
  return { ...product, options, variants, inStock: variants.some((variant) => variant.available) };
}

export function findFallback(id: string): CatalogProduct | undefined {
  return FALLBACK_CATALOG.find((p) => p.id === id);
}

export function isRegion(value: string): value is Region {
  return value === "US" || value === "CA" || value === "AU";
}

export function isSport(value: string): value is Sport {
  return value === "golf" || value === "boxing" || value === "racquet" || value === "lifestyle";
}

export function blockedForRegion(product: CatalogProduct, region: Region): boolean {
  return region !== "US" && product.usOnly;
}

export function sportFromShopify(productType: string, tags: string[], title: string): Sport | null {
  const hay = `${productType} ${tags.join(" ")} ${title}`.toLowerCase();
  if (/(gift card)/.test(hay)) return null;
  if (/(tennis bag)/.test(hay)) return "lifestyle";
  if (/(golf)/.test(hay)) return "golf";
  if (/(mma|boxing|punching|uppercut|speed ball|focus pad|bag glove|hand wrap)/.test(hay)) return "boxing";
  if (/(racquet|racket|padel|pickleball|tennis)/.test(hay)) return "racquet";
  if (/(football|soccer|basketball|baseball|dopp|leather ball|jump rope|tennis bag)/.test(hay)) return "lifestyle";
  return null;
}

export function isStage2Product(productType: string, title: string): boolean {
  const hay = `${productType} ${title}`.toLowerCase();
  return /(golf bag|punching bag|uppercut bag|boxing bag)/.test(hay);
}

export function isUsOnlyProduct(sport: Sport, productType: string, title: string): boolean {
  const hay = `${productType} ${title}`.toLowerCase();
  if (sport === "racquet") return true;
  return /mma glove/.test(hay);
}

export function sportLabelList(sports: string[]): string {
  return sports.map((s) => SPORT_NAMES[s as Sport] ?? s).join(" · ");
}
