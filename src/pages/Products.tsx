import React, { useMemo, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { useProducts } from '../context/products';
import ProductFormModal from '../components/products/ProductFormModal';
import { Button, Card, EmptyState, Input, PageHeader, Skeleton } from '../components/ui';
import { nameKey } from '../utils/customers';
import { formatCurrency } from '../utils/format';
import type { ProductRecord } from '../types/product';

const taxLabel = (tax: number) => (tax > 0 ? `PPN ${tax.toLocaleString('id-ID')}%` : 'Tanpa PPN');

/** Products and services: saved once, picked from the item list of an invoice (F5-02). */
const Products: React.FC = () => {
  const { products, loading } = useProducts();
  const [search, setSearch] = useState('');
  // undefined: closed; null: adding; a product: editing it.
  const [editing, setEditing] = useState<ProductRecord | null | undefined>(undefined);

  const shown = useMemo(() => {
    const q = nameKey(search);
    return q ? products.filter(p => p.nameKey.includes(q)) : products;
  }, [products, search]);

  const add = () => setEditing(null);

  return (
    <div className="mx-auto max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
      <PageHeader
        title="Produk & jasa"
        description="Simpan sekali, lalu pilih saat mengisi item invoice. Harga dan PPN terisi sendiri."
        actions={
          <Button icon={<Plus size={16} />} onClick={add}>
            Tambah produk
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Memuat produk">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          dashed
          icon={<Package size={26} />}
          title="Belum ada produk atau jasa"
          description="Tambahkan yang sering Anda tagih, atau simpan langsung dari item saat membuat invoice."
          action={<Button icon={<Plus size={16} />} onClick={add}>Tambah produk</Button>}
        />
      ) : (
        <>
          {products.length > 6 && (
            <Card padding="sm" className="mb-4">
              <Input
                type="search"
                leading={<Search size={16} />}
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari produk atau jasa…"
                aria-label="Cari produk"
              />
            </Card>
          )}

          {shown.length === 0 ? (
            <EmptyState title="Tidak ada yang cocok" description="Coba kata kunci lain." />
          ) : (
            <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm">
              {shown.map(p => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(p)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-neutral-50 focus:outline-none focus-visible:bg-neutral-50"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium text-neutral-900">{p.name}</span>
                      <span className="block text-xs text-neutral-500">
                        {taxLabel(p.tax)}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-neutral-900">{formatCurrency(p.price, p.currency)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ProductFormModal open={editing !== undefined} product={editing ?? undefined} onClose={() => setEditing(undefined)} />
    </div>
  );
};

export default Products;
