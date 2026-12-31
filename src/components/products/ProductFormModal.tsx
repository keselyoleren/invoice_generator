import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { Alert, Button, CurrencyInput, Field, Input, Modal, Select, Textarea } from '../ui';
import ConfirmDialog from '../ConfirmDialog';
import { useProducts } from '../../context/products';
import { useOrg } from '../../context/OrgContext';
import { useToast } from '../../context/ToastContext';
import { findProduct } from '../../utils/products';
import type { ProductInput, ProductRecord } from '../../types/product';
import { productSchema, type ProductFormValues, productValuesFrom } from './productSchema';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Edit this product; without it a new one is added. */
  product?: ProductRecord;
  /** Starting values for a new product, e.g. from an invoice item. */
  initial?: Partial<ProductInput>;
  onSaved?: (product: ProductRecord | undefined) => void;
}

/** Add, edit or remove a product or service. Warns, without blocking, about the same name twice. */
const ProductFormModal = ({ open, onClose, product, initial, onSaved }: ProductFormModalProps) => {
  const { products, createProduct, updateProduct, deleteProduct } = useProducts();
  const { role } = useOrg();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canDelete = !!product && (role === 'owner' || role === 'admin');
  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: productValuesFrom(product ?? initial) });

  useEffect(() => {
    if (open) reset(productValuesFrom(product ?? initial));
  }, [open, product, initial, reset]);

  const name = watch('name');
  const currency = watch('currency');
  const duplicate = name.trim() ? findProduct(products, name, product?.id) : undefined;

  const save = handleSubmit(async values => {
    setSaving(true);
    try {
      if (product) {
        await updateProduct(product.id, values);
        showToast('Produk diperbarui', 'success');
        onSaved?.(undefined);
      } else {
        const created = await createProduct(values);
        showToast('Produk disimpan', 'success');
        onSaved?.(created);
      }
      onClose();
    } catch (error) {
      console.error('Failed to save product', error);
      showToast('Gagal menyimpan produk. Coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  });

  const remove = async () => {
    if (!product) return;
    setSaving(true);
    try {
      await deleteProduct(product.id);
      showToast('Produk dihapus', 'success');
      setConfirmDelete(false);
      onClose();
    } catch (error) {
      console.error('Failed to delete product', error);
      showToast('Gagal menghapus produk. Coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={() => !saving && onClose()}
        title={product ? 'Edit produk / jasa' : 'Tambah produk / jasa'}
        footer={
          <>
            {canDelete && (
              <Button
                variant="ghost"
                icon={<Trash2 size={16} />}
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
                className="mr-auto text-danger-600 hover:bg-danger-50"
              >
                Hapus
              </Button>
            )}
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="product-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form
          id="product-form"
          // The modal can open from inside the invoice form; its submit must not reach that form.
          onSubmit={e => {
            e.stopPropagation();
            void save(e);
          }}
          noValidate className="space-y-4">
          <Field label="Nama produk / jasa" hint="Tampil sebagai deskripsi item di invoice." error={errors.name?.message}>
            <Input autoComplete="off" autoFocus placeholder="mis. Desain logo, 3 konsep" {...register('name')} />
          </Field>
          {duplicate && (
            <Alert tone="warning" role="status">
              Sudah ada <strong>{duplicate.name}</strong> di daftar.
            </Alert>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
            <Controller
              control={control}
              name="price"
              render={({ field: f }) => (
                <Field label="Harga satuan" error={errors.price?.message}>
                  <CurrencyInput currency={currency} value={f.value} onValueChange={f.onChange} onBlur={f.onBlur} ref={f.ref} />
                </Field>
              )}
            />
            <Field label="Mata uang">
              <Select {...register('currency')}>
                <option value="idr">IDR</option>
                <option value="usd">USD</option>
              </Select>
            </Field>
          </div>
          <Field label="PPN" hint="Isi 0 jika tidak dikenai PPN." error={errors.tax?.message}>
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="any"
              className="max-w-[8rem]"
              trailing={<span className="pr-3 text-sm text-neutral-400">%</span>}
              onFocus={e => e.target.select()}
              {...register('tax', { valueAsNumber: true })}
            />
          </Field>
          <Field label="Catatan internal" optional hint="Tidak tampil di invoice." error={errors.notes?.message}>
            <Textarea rows={2} {...register('notes')} />
          </Field>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        destructive
        title="Hapus produk ini?"
        description="Invoice yang sudah memakai produk ini tidak berubah."
        confirmLabel="Hapus"
        loading={saving}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
};

export default ProductFormModal;
