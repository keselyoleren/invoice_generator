import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from './AuthContext';
import { useOrg } from './OrgContext';
import { paths } from '../services/workspace';
import * as service from '../services/products';
import type { ProductRecord } from '../types/product';
import { ProductContext, type ProductContextType } from './products';

/** Live list of the active workspace's products and services, sorted by name. */
export const ProductProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { orgId } = useOrg();
  const uid = user?.uid ?? null;
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) {
      setProducts([]);
      setLoading(!!uid);
      return;
    }
    setLoading(true);
    return onSnapshot(
      query(collection(db, paths.products(orgId)), orderBy('nameKey')),
      snap => {
        setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() }) as ProductRecord));
        setLoading(false);
      },
      error => {
        console.error('Error fetching products:', error);
        setLoading(false);
      }
    );
  }, [orgId, uid]);

  const need = useCallback(() => {
    if (!orgId || !uid) throw new Error('Sign in to manage products');
    return { orgId, uid };
  }, [orgId, uid]);

  const value = useMemo<ProductContextType>(
    () => ({
      products,
      loading,
      createProduct: input => {
        const { orgId, uid } = need();
        return service.createProduct(db, orgId, uid, input);
      },
      updateProduct: (id, input) => service.updateProduct(db, need().orgId, id, input),
      deleteProduct: id => service.deleteProduct(db, need().orgId, id),
    }),
    [products, loading, need]
  );

  return <ProductContext.Provider value={value}>{children}</ProductContext.Provider>;
};
