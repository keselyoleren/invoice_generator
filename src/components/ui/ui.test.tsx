import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Alert,
  Button,
  SegmentedControl,
  Combobox,
  CurrencyInput,
  Dropdown,
  Field,
  Input,
  StatusBadge,
  formatCurrencyValue,
  parseCurrencyText,
} from '.';

describe('parseCurrencyText / formatCurrencyValue', () => {
  it('groups rupiah by thousands and keeps the number', () => {
    expect(parseCurrencyText('1500000', 'idr')).toEqual({ text: '1.500.000', value: 1_500_000 });
    expect(parseCurrencyText('Rp 1.500.0007', 'idr')).toEqual({ text: '15.000.007', value: 15_000_007 });
    expect(parseCurrencyText('abc', 'idr')).toEqual({ text: '', value: 0 });
    expect(parseCurrencyText('-500', 'idr').value).toBe(500);
    expect(formatCurrencyValue(2_500_000, 'idr')).toBe('2.500.000');
    expect(formatCurrencyValue(0, 'idr')).toBe('');
  });

  it('allows two decimals for dollars', () => {
    expect(parseCurrencyText('1234.567', 'usd')).toEqual({ text: '1,234.56', value: 1234.56 });
    expect(parseCurrencyText('12.', 'usd')).toEqual({ text: '12.', value: 12 });
    expect(formatCurrencyValue(1234.5, 'usd')).toBe('1,234.5');
  });
});

describe('CurrencyInput', () => {
  it('formats while typing and reports a number', async () => {
    const onValueChange = vi.fn();
    const Wrapper = () => {
      const [v, setV] = useState(0);
      return (
        <Field label="Harga">
          <CurrencyInput value={v} onValueChange={n => { setV(n); onValueChange(n); }} />
        </Field>
      );
    };
    render(<Wrapper />);
    const input = screen.getByLabelText('Harga');
    await userEvent.type(input, '1500000');
    expect(input).toHaveValue('1.500.000');
    expect(onValueChange).toHaveBeenLastCalledWith(1_500_000);
  });
});

describe('Field', () => {
  it('links label, hint and error to the control', () => {
    render(
      <Field label="Email" hint="Untuk login" error="Wajib diisi">
        <Input />
      </Field>
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAccessibleDescription('Untuk login Wajib diisi');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Button', () => {
  it('is disabled and busy while loading', () => {
    render(<Button loading>Simpan</Button>);
    const button = screen.getByRole('button', { name: 'Simpan' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});

describe('StatusBadge', () => {
  it('shows the translated status', () => {
    render(<><StatusBadge status="overdue" /><StatusBadge status="partially_paid" language="en" /></>);
    expect(screen.getByText('Jatuh Tempo')).toBeInTheDocument();
    expect(screen.getByText('Partially paid')).toBeInTheDocument();
  });
});

describe('Dropdown', () => {
  it('opens a menu and runs the chosen action', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <Dropdown
        trigger="⋯"
        label="Aksi invoice"
        items={[
          { label: 'Edit', onSelect: onEdit },
          { label: 'Hapus', onSelect: onDelete, danger: true, separated: true },
        ]}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Aksi invoice' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    await user.click(screen.getByRole('menuitem', { name: 'Hapus' }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onEdit).not.toHaveBeenCalled();
  });
});

describe('Combobox', () => {
  it('filters by what is typed and selects an option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Field label="Pelanggan">
        <Combobox
          value={null}
          onChange={onChange}
          options={[
            { value: 'a', label: 'Toko Sinar', description: 'sinar@toko.test' },
            { value: 'b', label: 'Warung Bu Rina' },
          ]}
        />
      </Field>
    );
    await user.type(screen.getByLabelText('Pelanggan'), 'rina');
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(1);
    await user.click(options[0]);
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('Alert announces errors at once and results politely', () => {
    render(
      <>
        <Alert tone="danger">Password salah.</Alert>
        <Alert tone="success">Email terkirim.</Alert>
      </>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Password salah.');
    expect(screen.getByRole('status')).toHaveTextContent('Email terkirim.');
  });

  it('SegmentedControl marks the chosen segment and skips disabled ones', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Tampilan"
        value="form"
        onChange={onChange}
        options={[
          { value: 'form', label: 'Form' },
          { value: 'preview', label: 'Preview', disabled: true },
        ]}
      />
    );
    expect(screen.getByRole('group', { name: 'Tampilan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Form' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
