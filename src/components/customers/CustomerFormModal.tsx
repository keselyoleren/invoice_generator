import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Field, Input, Modal, Textarea } from '../ui';
import { useCustomers } from '../../context/customers';
import { useToast } from '../../context/ToastContext';
import { findDuplicate } from '../../utils/customers';
import type { CustomerRecord } from '../../types/customer';
import { customerSchema, CustomerFormValues, customerValuesFrom } from './customerSchema';

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Edit this customer; without it a new one is added. */
  customer?: CustomerRecord;
  onSaved?: (customer: CustomerRecord | undefined) => void;
}

/** Add or edit a customer. Warns, without blocking, about a likely duplicate. */
const CustomerFormModal = ({ open, onClose, customer, onSaved }: CustomerFormModalProps) => {
  const { customers, createCustomer, updateCustomer } = useCustomers();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CustomerFormValues>({ resolver: zodResolver(customerSchema), defaultValues: customerValuesFrom(customer) });

  useEffect(() => {
    if (open) reset(customerValuesFrom(customer));
  }, [open, customer, reset]);

  const name = watch('name');
  const email = watch('email');
  const duplicate = name.trim() ? findDuplicate(customers, { name, email }, customer?.id) : undefined;

  const save = handleSubmit(async values => {
    setSaving(true);
    try {
      if (customer) {
        await updateCustomer(customer.id, values);
        showToast('Pelanggan diperbarui', 'success');
        onSaved?.(undefined);
      } else {
        const created = await createCustomer(values);
        showToast('Pelanggan ditambahkan', 'success');
        onSaved?.(created);
      }
      onClose();
    } catch (error) {
      console.error('Failed to save customer', error);
      showToast('Gagal menyimpan pelanggan. Coba lagi.', 'error');
    } finally {
      setSaving(false);
    }
  });

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={customer ? 'Edit pelanggan' : 'Tambah pelanggan'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="customer-form" loading={saving}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={save} noValidate className="space-y-4">
        <Field label="Nama" error={errors.name?.message}>
          <Input autoComplete="off" autoFocus {...register('name')} />
        </Field>
        {duplicate && (
          <Alert tone="warning" role="status">
            Sudah ada pelanggan <strong>{duplicate.name}</strong>
            {duplicate.email ? ` (${duplicate.email})` : ''}. Pastikan ini bukan orang yang sama.
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" optional error={errors.email?.message}>
            <Input type="email" inputMode="email" autoComplete="off" {...register('email')} />
          </Field>
          <Field label="Telepon / WhatsApp" optional error={errors.phone?.message}>
            <Input type="tel" inputMode="tel" autoComplete="off" placeholder="0812 3456 7890" {...register('phone')} />
          </Field>
        </div>
        <Field label="Alamat" optional error={errors.address?.message}>
          <Textarea rows={3} {...register('address')} />
        </Field>
        <Field label="NPWP" optional error={errors.taxId?.message}>
          <Input autoComplete="off" {...register('taxId')} />
        </Field>
        <Field label="Catatan internal" optional hint="Tidak tampil di invoice." error={errors.notes?.message}>
          <Textarea rows={2} {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
};

export default CustomerFormModal;
