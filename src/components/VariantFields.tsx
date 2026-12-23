"use client";

import type { CatalogProduct } from "@/lib/catalog";
import { optionValueAvailable, selectableOptions } from "@/lib/variants";

export function VariantFields({
  product,
  selection,
  onChange,
  idPrefix,
}: {
  product: CatalogProduct;
  selection: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  idPrefix: string;
}) {
  const options = selectableOptions(product);
  if (options.length === 0) return null;

  return (
    <div className="variant-fields">
      {options.map((option) => {
        const id = `${idPrefix}-${option.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
        return (
          <label key={option.name} className="variant-field" htmlFor={id}>
            <span>{option.name}</span>
            <select
              id={id}
              value={selection[option.name] || ""}
              onChange={(event) => onChange({ ...selection, [option.name]: event.target.value })}
            >
              <option value="">Select {option.name}</option>
              {option.values.map((value) => {
                const available = optionValueAvailable(product, selection, option.name, value);
                return (
                  <option key={value} value={value} disabled={!available}>
                    {available ? value : `${value} — unavailable`}
                  </option>
                );
              })}
            </select>
          </label>
        );
      })}
    </div>
  );
}
