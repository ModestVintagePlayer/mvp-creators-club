"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogProduct, Region } from "@/lib/catalog";
import {
  STAGE1_BAG_CATEGORIES,
  STAGE1_BAG_LIMIT_USD,
  STAGE1_BAG_MAX_ITEMS,
  bagBlockLabel,
  bagSummary,
  bagTotalUsd,
  defaultStage1BagCategory,
  formatUsd,
  isStage1Eligible,
  productRrpUsd,
  stage1AddBlockReason,
  stage1BagCategory,
  type Stage1BagCategory,
  type Stage1BagItem,
} from "@/lib/creator-bag";
import { giftLabel, matchVariant, needsVariantChoice } from "@/lib/variants";
import { VariantFields } from "./VariantFields";

export function Stage1BagSummary({
  items,
  onRemove,
}: {
  items: Stage1BagItem[];
  onRemove?: (productId: string) => void;
}) {
  const total = bagTotalUsd(items);
  const remaining = Math.max(0, STAGE1_BAG_LIMIT_USD - total);
  const full = items.length >= STAGE1_BAG_MAX_ITEMS;
  return (
    <div className="bag-summary" role="status">
      <div className="bag-summary-top">
        <div>
          <p className="bag-summary-k">Stage 1 Creator Bag</p>
          <p className="bag-summary-v">{bagSummary(items)}</p>
        </div>
        <p className="bag-summary-remain">{full ? "Bag full" : `$${formatUsd(remaining)} remaining`}</p>
      </div>
      {items.length > 0 ? (
        <ul className="bag-chips">
          {items.map((item) => (
            <li key={item.productId} className="bag-chip">
              <span className="bag-chip-thumb">
                {item.productImage ? <img src={item.productImage} alt="" /> : null}
              </span>
              <span className="bag-chip-copy">
                <span className="bag-chip-title">{giftLabel(item.productTitle, item.variantTitle)}</span>
                <span className="bag-chip-price">${formatUsd(item.rrpUsd)} USD RRP</span>
              </span>
              {onRemove ? (
                <button type="button" className="bag-chip-remove" aria-label={`Remove ${item.productTitle}`} onClick={() => onRemove(item.productId)}>
                  ×
                </button>
              ) : null}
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
  sports,
  idPrefix,
  onChange,
}: {
  products: CatalogProduct[];
  items: Stage1BagItem[];
  selections: Record<string, Record<string, string>>;
  country: Region;
  sports?: string[] | null;
  idPrefix: string;
  onChange: (next: Stage1BagItem[], nextSelections: Record<string, Record<string, string>>) => void;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const eligible = useMemo(
    () => products.filter((product) => isStage1Eligible(product) || items.some((item) => item.productId === product.id)),
    [products, items],
  );
  const [category, setCategory] = useState<Stage1BagCategory>(() => defaultStage1BagCategory(sports));
  const visible = eligible.filter((product) => stage1BagCategory(product) === category);

  useEffect(() => {
    setCategory(defaultStage1BagCategory(sports));
  }, [sports]);

  useEffect(() => {
    railRef.current?.scrollTo({ left: 0 });
  }, [category]);

  function removeItem(productId: string) {
    onChange(
      items.filter((item) => item.productId !== productId),
      selections,
    );
  }

  function toggle(product: CatalogProduct) {
    const existing = items.find((item) => item.productId === product.id);
    if (existing) {
      removeItem(product.id);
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

  function scrollRail(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * Math.max(240, rail.clientWidth * 0.8), behavior: "smooth" });
  }

  return (
    <div className="bag-picker">
      <Stage1BagSummary items={items} onRemove={removeItem} />
      <div className="bag-tabs" role="tablist" aria-label="Stage 1 categories">
        {STAGE1_BAG_CATEGORIES.map((tab) => {
          const count = eligible.filter((product) => stage1BagCategory(product) === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={category === tab.id}
              className={`bag-tab${category === tab.id ? " is-active" : ""}`}
              onClick={() => setCategory(tab.id)}
            >
              {tab.label}
              <span>{count}</span>
            </button>
          );
        })}
      </div>
      <div className="bag-rail-wrap">
        <button type="button" className="bag-rail-arrow bag-rail-arrow-left" aria-label="Previous Stage 1 pieces" onClick={() => scrollRail(-1)}>
          ‹
        </button>
        <div className="bag-rail" ref={railRef}>
          {visible.map((product) => {
            const selected = items.some((item) => item.productId === product.id);
            const selection = selections[product.id] || {};
            const needsChoice = needsVariantChoice(product);
            const variantReady = !needsChoice || Boolean(matchVariant(product, selection)?.available);
            const block = selected ? null : stage1AddBlockReason(product, items, products, country);
            const disabledReason = bagBlockLabel(block) || (!selected && needsChoice && !variantReady ? "Choose options" : null);
            const rrp = productRrpUsd(product, matchVariant(product, selection)?.id);
            return (
              <article className={`bag-card${selected ? " is-sel" : ""}${disabledReason ? " is-blocked" : ""}`} key={product.id}>
                <div className="bag-card-media">
                  {product.image ? <img src={product.image} alt={product.title} /> : null}
                </div>
                <p className="bag-card-title">{product.title}</p>
                <p className="bag-card-price">{rrp !== null ? `$${formatUsd(rrp)} USD RRP` : "USD RRP unavailable"}</p>
                <div className="bag-card-variant">
                  {needsChoice ? (
                    <VariantFields
                      product={product}
                      selection={selection}
                      idPrefix={`${idPrefix}-${product.id}`}
                      onChange={(next) => updateSelection(product, next)}
                    />
                  ) : null}
                </div>
                <button
                  type="button"
                  className="bag-card-add"
                  disabled={Boolean(disabledReason)}
                  onClick={() => toggle(product)}
                >
                  {selected ? "In Bag · Remove" : disabledReason || "Add to Bag"}
                </button>
              </article>
            );
          })}
        </div>
        <button type="button" className="bag-rail-arrow bag-rail-arrow-right" aria-label="Next Stage 1 pieces" onClick={() => scrollRail(1)}>
          ›
        </button>
      </div>
    </div>
  );
}
