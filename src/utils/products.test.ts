import { describe, expect, it } from 'vitest';
import { cleanProduct, findProduct, itemFromProduct, searchProducts } from './products';
import type { ProductRecord } from '../types/product';

const product = (name: string, extra: Partial<ProductRecord> = {}): ProductRecord => ({
  id: name,
  name,
  nameKey: name.toLowerCase(),
  price: 100_000,
  currency: 'idr',
  tax: 0,
  createdAt: '',
  updatedAt: '',
  createdBy: 'u',
  ...extra,
});

describe('products', () => {
  it('cleans form input', () => {
    expect(cleanProduct({ name: '  Desain   logo ', price: -5, currency: 'idr', tax: 140, notes: '  ' })).toEqual({
      name: 'Desain logo',
      price: 0,
      currency: 'idr',
      tax: 100,
    });
    expect(cleanProduct({ name: 'X', price: 10, currency: 'usd', tax: 11, notes: ' VIP ' }).notes).toBe('VIP');
  });

  it('finds a product by name, ignoring case and spaces', () => {
    const list = [product('Desain logo')];
    expect(findProduct(list, ' desain  LOGO ')?.id).toBe('Desain logo');
    expect(findProduct(list, 'Desain logo', 'Desain logo')).toBeUndefined();
    expect(findProduct(list, '')).toBeUndefined();
  });

  it('puts names that start with the search first', () => {
    const list = [product('Cetak logo'), product('Logo animasi'), product('Foto produk')];
    expect(searchProducts(list, 'logo').map(p => p.name)).toEqual(['Logo animasi', 'Cetak logo']);
    expect(searchProducts(list, '', 2)).toHaveLength(2);
  });

  it('fills an item, with the price only in the same currency', () => {
    const p = product('Hosting', { price: 20, currency: 'usd', tax: 11 });
    expect(itemFromProduct(p, 'usd')).toEqual({ description: 'Hosting', price: 20, tax: 11 });
    expect(itemFromProduct(p, 'idr')).toEqual({ description: 'Hosting', tax: 11 });
  });
});
