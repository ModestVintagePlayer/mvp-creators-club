"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CatalogProduct, Region } from "@/lib/catalog";
import {
  STAGE1_BAG_CATEGORIES,
  STAGE1_BAG_LIMIT_USD,
  bagBlockLabel,
  bagItemCount,
  bagItemKey,
  bagItemQuantity,
  bagQuantityForProduct,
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

export function KitAllowance({ total }: { total: number }) {
  const used = Math.min(100, Math.round((total / STAGE1_BAG_LIMIT_USD) * 100));
  const near = total >= STAGE1_BAG_LIMIT_USD * 0.8;
  const reached = total >= STAGE1_BAG_LIMIT_USD;
  return (
    <div className={`kit-allowance${near ? " is-near" : ""}${reached ? " is-full" : ""}`}>
      <p>Kit allowance up to US$250</p>
      <div className="kit-allowance-track" aria-hidden="true"><span style={{ width: `${used}%` }} /></div>
      {near && !reached ? <p className="kit-allowance-limit">US${formatUsd(Math.max(0, STAGE1_BAG_LIMIT_USD - total))} remaining</p> : null}
      {reached ? <p className="kit-allowance-limit">Kit allowance reached</p> : null}
    </div>
  );
}

export function Stage1BagSummary({
  items,
  onRemove,
}: {
  items: Stage1BagItem[];
  onRemove?: (key: string) => void;
}) {
  return (
    <div className="bag-summary" role="status">
      <div className="bag-summary-top">
        <div>
          <p className="bag-summary-k">Stage 1 Creator Kit</p>
          <p className="bag-summary-v">{bagSummary(items)}</p>
        </div>
      </div>
      {items.length > 0 ? (
        <ul className="bag-chips">
          {items.map((item) => (
            <li key={bagItemKey(item)} className="bag-chip">
              <span className="bag-chip-thumb">
                {item.productImage ? <img src={item.productImage} alt="" /> : null}
              </span>
              <span className="bag-chip-copy">
                <span className="bag-chip-title">
                  {giftLabel(item.productTitle, item.variantTitle)}
                  {bagItemQuantity(item) > 1 ? ` × ${bagItemQuantity(item)}` : ""}
                </span>
                <span className="bag-chip-price">US${formatUsd(item.rrpUsd * bagItemQuantity(item))}</span>
              </span>
              {onRemove ? (
                <button type="button" className="bag-chip-remove" aria-label={`Remove ${item.productTitle}`} onClick={() => onRemove(bagItemKey(item))}>
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="bag-summary-empty">Add any mix of eligible Stage 1 items. Kit allowance up to US$250.</p>
      )}
    </div>
  );
}

export function Stage1OrderSummary({
  items,
  onRemove,
}: {
  items: Stage1BagItem[];
  onRemove?: (key: string) => void;
}) {
  const total = bagTotalUsd(items);
  const remaining = Math.max(0, STAGE1_BAG_LIMIT_USD - total);
  const count = bagItemCount(items);
  const nearLimit = total >= STAGE1_BAG_LIMIT_USD * 0.8;
  return (
    <aside className="order-summary">
      <p className="bag-summary-k">Creator Kit Summary</p>
      {items.length > 0 ? (
        <ul className="order-lines">
          {items.map((item) => (
            <li key={bagItemKey(item)} className="order-line">
              <span className="bag-chip-thumb">
                {item.productImage ? <img src={item.productImage} alt="" /> : null}
              </span>
              <span className="bag-chip-copy">
                <span className="bag-chip-title">{giftLabel(item.productTitle, item.variantTitle)}</span>
                <span className="bag-chip-price">
                  {bagItemQuantity(item) > 1 ? `Qty ${bagItemQuantity(item)} · ` : ""}
                  US${formatUsd(item.rrpUsd * bagItemQuantity(item))}
                </span>
              </span>
              {onRemove ? (
                <button type="button" className="bag-chip-remove" aria-label={`Remove ${item.productTitle}`} onClick={() => onRemove(bagItemKey(item))}>
                  ×
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="bag-summary-empty">Your Creator Kit is empty.</p>
      )}
      <p className="order-meter">{count} {count === 1 ? "item" : "items"}</p>
      <KitAllowance total={total} />
      {nearLimit && remaining > 0 ? <p className="order-remain">Kit allowance is nearly used.</p> : null}
      <div className="order-total">
        <span>Order Total</span>
        <strong>$0.00</strong>
      </div>
    </aside>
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

  function removeItem(key: string) {
    onChange(
      items.flatMap((item) => {
        if (bagItemKey(item) !== key) return [item];
        const quantity = bagItemQuantity(item) - 1;
        return quantity > 0 ? [{ ...item, quantity }] : [];
      }),
      selections,
    );
  }

  function addItem(product: CatalogProduct) {
    const block = stage1AddBlockReason(product, items, products, country);
    if (block) return;
    const selection = selections[product.id] || {};
    const variant = needsVariantChoice(product) ? matchVariant(product, selection) : product.variants.find((entry) => entry.available) || product.variants[0];
    if (needsVariantChoice(product) && (!variant || !variant.available)) return;
    const rrpUsd = productRrpUsd(product, variant?.id) ?? 0;
    const nextItem: Stage1BagItem = {
      productId: product.id,
      productTitle: product.title,
      productImage: product.image || null,
      variantId: variant?.id ?? null,
      variantTitle: variant && variant.title !== "Default" ? variant.title : null,
      variantOptions: variant?.options || {},
      shopifyVariantId: variant?.shopifyVariantId ?? product.shopifyVariantId ?? null,
      rrpUsd,
      quantity: 1,
    };
    const existing = items.find((item) => bagItemKey(item) === bagItemKey(nextItem));
    onChange(
      existing
        ? items.map((item) => (bagItemKey(item) === bagItemKey(nextItem) ? { ...item, quantity: bagItemQuantity(item) + 1 } : item))
        : [...items, nextItem],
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
      <div className="bag-rail-head">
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
        <div className="bag-rail-nav">
          <button type="button" className="bag-rail-arrow" aria-label="Previous Stage 1 pieces" onClick={() => scrollRail(-1)}>
            ‹
          </button>
          <button type="button" className="bag-rail-arrow" aria-label="Next Stage 1 pieces" onClick={() => scrollRail(1)}>
            ›
          </button>
        </div>
      </div>
      <div className="bag-rail-wrap">
        <div className="bag-rail" ref={railRef}>
          {visible.map((product) => {
            const quantity = bagQuantityForProduct(items, product.id);
            const selection = selections[product.id] || {};
            const needsChoice = needsVariantChoice(product);
            const variantReady = !needsChoice || Boolean(matchVariant(product, selection)?.available);
            const block = stage1AddBlockReason(product, items, products, country);
            const limitReached = block === "Would exceed $250 USD RRP";
            const disabledReason = needsChoice && !variantReady ? "Choose options" : block && !limitReached ? bagBlockLabel(block) : null;
            const addBlocked = Boolean(disabledReason) || limitReached;
            const rrp = productRrpUsd(product, matchVariant(product, selection)?.id);
            return (
              <article className={`bag-card${quantity > 0 ? " is-sel" : ""}${disabledReason && quantity === 0 ? " is-blocked" : ""}`} key={product.id}>
                <div className="bag-card-media">
                  {product.image ? <img src={product.image} alt={product.title} /> : null}
                </div>
                <p className="bag-card-title">{product.title}</p>
                <p className="bag-card-price">{rrp !== null ? `US$${formatUsd(rrp)}` : "Price unavailable"}</p>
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
                {quantity > 0 ? (
                  <div className="bag-qty-stepper" role="group" aria-label={`${product.title} quantity`}>
                    <button
                      type="button"
                      aria-label={`Remove one ${product.title}`}
                      onClick={() => {
                        const current = items.find((item) => item.productId === product.id);
                        if (current) removeItem(bagItemKey(current));
                      }}
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button type="button" aria-label={`Add another ${product.title}`} disabled={addBlocked} onClick={() => addItem(product)}>
                      +
                    </button>
                  </div>
                ) : (
                  <button type="button" className="bag-card-add" disabled={addBlocked} onClick={() => addItem(product)}>
                    {disabledReason || "Add"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
