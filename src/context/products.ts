import { createContext, useContext } from 'react';
import type { ProductInput, ProductRecord } from '../types/product';

export interface ProductContextType {
  products: ProductRecord[];
  loading: boolean;
  createProduct: (input: ProductInput) => Promise<ProductRecord>;
  updateProduct: (id: string, input: ProductInput) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
}

export const ProductContext = createContext<ProductContextType | undefined>(undefined);

export const useProducts = () => {
  const context = useContext(ProductContext);
  if (!context) throw new Error('useProducts must be used within a ProductProvider');
  return context;
};
