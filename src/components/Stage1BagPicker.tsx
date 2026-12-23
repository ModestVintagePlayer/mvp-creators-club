"use client";

import type { CatalogProduct, Region } from "@/lib/catalog";
import {
  STAGE1_BAG_LIMIT_USD,
  bagSummary,
  formatUsd,
  isStage1Eligible,
  productRrpUsd,
  stage1AddBlockReason,
  type Stage1BagItem,
} from "@/lib/creator-bag";
import { giftLabel, matchVariant, needsVariantChoice } from "@/lib/variants";
import { VariantFields } from "./VariantFields";

export function Stage1BagSummary({ items }: { items: Stage1BagItem[] }) {
  return (
    <div className="bag-summary" role="status">
      <p className="bag-summary-k">Stage 1 Creator Bag</p>
      <p className="bag-summary-v">{bagSummary(items)}</p>
      <p className="bag-summary-rule">Up to 2 items · US${STAGE1_BAG_LIMIT_USD} RRP or under · max 1 racquet</p>
      {items.length > 0 ? (
        <ul className="bag-summary-list">
          {items.map((item) => (
            <li key={item.productId}>
              {giftLabel(item.productTitle, item.variantTitle)} · ${formatUsd(item.rrpUsd)} USD RRP
            </li>
          ))}
        </ul>
      ) : (
        <p className="bag-summary-empty">Add 1 or 2 eligible Stage 1 items.</p>
      )}
    </div>
  );
}

export function Stage1BagPicker({
  products,
  items,
  selections,
  country,
  idPrefix,
  onChange,
}: {
  products: CatalogProduct[];
  items: Stage1BagItem[];
  selections: Record<string, Record<string, string>>;
  country: Region;
  idPrefix: string;
  onChange: (next: Stage1BagItem[], nextSelections: Record<string, Record<string, string>>) => void;
}) {
  const eligible = products.filter((product) => isStage1Eligible(product) || items.some((item) => item.productId === product.id));

  function toggle(product: CatalogProduct) {
    const existing = items.find((item) => item.productId === product.id);
    if (existing) {
      onChange(
        items.filter((item) => item.productId !== product.id),
        selections,
      );
      return;
    }
    const block = stage1AddBlockReason(product, items, products, country);
    if (block) return;
    const selection = selections[product.id] || {};
    const variant = needsVariantChoice(product) ? matchVariant(product, selection) : product.variants.find((entry) => entry.available) || product.variants[0];
    if (needsVariantChoice(product) && (!variant || !variant.available)) return;
    const rrpUsd = productRrpUsd(product, variant?.id) ?? 0;
    onChange(
      [
        ...items,
        {
          productId: product.id,
          productTitle: product.title,
          productImage: product.image || null,
          variantId: variant?.id ?? null,
          variantTitle: variant && variant.title !== "Default" ? variant.title : null,
          variantOptions: variant?.options || {},
          shopifyVariantId: variant?.shopifyVariantId ?? product.shopifyVariantId ?? null,
          rrpUsd,
        },
      ],
      selections,
    );
  }

  function updateSelection(product: CatalogProduct, nextSelection: Record<string, string>) {
    const nextSelections = { ...selections, [product.id]: nextSelection };
    const variant = matchVariant(product, nextSelection);
    const nextItems = items.map((item) => {
      if (item.productId !== product.id) return item;
      return {
        ...item,
        variantId: variant?.id ?? null,
        variantTitle: variant && variant.title !== "Default" ? variant.title : null,
        variantOptions: variant?.options || nextSelection,
        shopifyVariantId: variant?.shopifyVariantId ?? product.shopifyVariantId ?? null,
        rrpUsd: productRrpUsd(product, variant?.id) ?? item.rrpUsd,
      };
    });
    onChange(nextItems, nextSelections);
  }

  return (
    <div className="bag-picker">
      <Stage1BagSummary items={items} />
      <div className="bag-grid">
        {eligible.map((product) => {
          const selected = items.some((item) => item.productId === product.id);
          const block = selected ? null : stage1AddBlockReason(product, items, products, country);
          const rrp = productRrpUsd(product);
          return (
            <article className={`bag-card${selected ? " is-sel" : ""}${block ? " is-blocked" : ""}`} key={product.id}>
              <div className="bag-card-media">
                {product.image ? <img src={product.image} alt={product.title} /> : null}
              </div>
              <p className="bag-card-title">{product.title}</p>
              <p className="bag-card-price">{rrp !== null ? `$${formatUsd(rrp)} USD RRP` : "USD RRP unavailable"}</p>
              {selected && needsVariantChoice(product) ? (
                <VariantFields
                  product={product}
                  selection={selections[product.id] || {}}
                  idPrefix={`${idPrefix}-${product.id}`}
                  onChange={(next) => updateSelection(product, next)}
                />
              ) : null}
              <button type="button" className="bag-card-add" disabled={Boolean(block)} onClick={() => toggle(product)}>
                {selected ? "Remove from bag" : block || "Add to Creator Bag"}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
