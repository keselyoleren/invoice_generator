import { nameKey } from './customers';
import type { ProductInput, ProductRecord } from '../types/product';

/** Cleaned-up form input: trimmed name, rounded numbers, an empty note left out. */
export const cleanProduct = (input: ProductInput): ProductInput => {
  const out: ProductInput = {
    name: input.name.trim().replace(/\s+/g, ' '),
    price: Math.max(Number(input.price) || 0, 0),
    currency: input.currency === 'usd' ? 'usd' : 'idr',
    tax: Math.min(Math.max(Number(input.tax) || 0, 0), 100),
  };
  if (input.notes?.trim()) out.notes = input.notes.trim();
  return out;
};

/** The product with the same name, if there is one. */
export const findProduct = (products: ProductRecord[], name: string, ignoreId?: string): ProductRecord | undefined => {
  const key = nameKey(name);
  return key ? products.find(p => p.id !== ignoreId && p.nameKey === key) : undefined;
};

/**
 * Products matching what was typed, best first: names that start with it,
 * then names that contain it. Empty input lists the first ones.
 */
export const searchProducts = (products: ProductRecord[], query: string, limit = 8): ProductRecord[] => {
  const q = nameKey(query);
  if (!q) return products.slice(0, limit);
  const starts = products.filter(p => p.nameKey.startsWith(q));
  const contains = products.filter(p => !p.nameKey.startsWith(q) && p.nameKey.includes(q));
  return [...starts, ...contains].slice(0, limit);
};

/** An invoice item made from a product. The price is used only in the invoice's own currency. */
export const itemFromProduct = (
  product: ProductRecord,
  currency: 'idr' | 'usd'
): { description: string; price?: number; tax: number } => ({
  description: product.name,
  ...(product.currency === currency ? { price: product.price } : {}),
  tax: product.tax,
});
