import type { CatalogOption, CatalogProduct, CatalogVariant } from "./catalog";

export type VariantChoice = {
  id: string;
  title: string;
  options: Record<string, string>;
  shopifyVariantId?: string;
};

export function selectableOptions(product: CatalogProduct): CatalogOption[] {
  return (product.options || []).filter((option) => option.values.length > 1 && option.name.trim().toLowerCase() !== "title");
}

export function needsVariantChoice(product: CatalogProduct): boolean {
  return selectableOptions(product).length > 0;
}

export function findVariant(product: CatalogProduct, variantId: string): CatalogVariant | undefined {
  return (product.variants || []).find((variant) => variant.id === variantId);
}

export function defaultVariant(product: CatalogProduct): CatalogVariant | undefined {
  const variants = product.variants || [];
  return variants.find((variant) => variant.available) || variants[0];
}

export function matchVariant(product: CatalogProduct, selection: Record<string, string>): CatalogVariant | undefined {
  const required = selectableOptions(product);
  if (required.some((option) => !selection[option.name])) return undefined;
  return (product.variants || []).find((variant) =>
    required.every((option) => variant.options[option.name] === selection[option.name]),
  );
}

export function optionValueAvailable(
  product: CatalogProduct,
  selection: Record<string, string>,
  optionName: string,
  value: string,
): boolean {
  const required = selectableOptions(product);
  return (product.variants || []).some((variant) => {
    if (!variant.available) return false;
    if (variant.options[optionName] !== value) return false;
    return required.every((option) => {
      if (option.name === optionName) return true;
      const chosen = selection[option.name];
      return !chosen || variant.options[option.name] === chosen;
    });
  });
}

export function giftLabel(productTitle: string | null | undefined, variantTitle: string | null | undefined): string {
  const title = productTitle || "Selected MVP piece";
  if (!variantTitle || variantTitle === "Default" || variantTitle === "Default Title") return title;
  return `${title} · ${variantTitle}`;
}

export function choiceFromVariant(variant: CatalogVariant): VariantChoice {
  return {
    id: variant.id,
    title: variant.title,
    options: variant.options,
    shopifyVariantId: variant.shopifyVariantId,
  };
}

export function resolveChosenVariant(
  product: CatalogProduct,
  variantId: string,
): { variant: CatalogVariant | null; error?: string } {
  if (!needsVariantChoice(product)) {
    return { variant: defaultVariant(product) ?? null };
  }
  if (!variantId) return { variant: null, error: "Please choose the hand, size, or weight for this piece." };
  const variant = findVariant(product, variantId);
  if (!variant) return { variant: null, error: "Please choose a valid option for this piece." };
  if (!variant.available) return { variant: null, error: "That option is currently unavailable." };
  return { variant };
}
