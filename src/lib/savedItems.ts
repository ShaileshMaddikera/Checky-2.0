/**
 * Saved ("♡ Save") products. Kept as whole Product objects, not just ids, so
 * the Saved tab can show items from earlier searches, and stored in
 * localStorage so they survive a reload. No Next.js or alias imports, so
 * plain Node can unit-test it.
 */
import type { Product } from './types';

export const SAVED_STORAGE_KEY = 'checky:saved:v1';
export const MAX_SAVED = 100;

export function productKey(p: Pick<Product, 'asin' | 'url'>): string {
  return p.asin ?? p.url;
}

/** Add the product if it isn't saved, remove it if it is. Newest first. */
export function toggleSaved(saved: Product[], product: Product): Product[] {
  const key = productKey(product);
  if (saved.some((p) => productKey(p) === key)) {
    return saved.filter((p) => productKey(p) !== key);
  }
  return [product, ...saved].slice(0, MAX_SAVED);
}

export function savedKeys(saved: Product[]): Set<string> {
  return new Set(saved.map(productKey));
}

/** Parse what localStorage holds. Anything malformed is dropped, never thrown. */
export function parseSaved(raw: string | null): Product[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Product;
    if (typeof p.title !== 'string' || typeof p.url !== 'string' || !p.title || !p.url) continue;
    const key = productKey(p);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length === MAX_SAVED) break;
  }
  return out;
}

export function serializeSaved(saved: Product[]): string {
  return JSON.stringify(saved.slice(0, MAX_SAVED));
}
