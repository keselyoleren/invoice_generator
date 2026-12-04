import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import MonthlyChart from './MonthlyChart';

const months = [
  { month: '2026-11', billed: 1500000, received: 400000 },
  { month: '2026-12', billed: 0, received: 600000 },
];

describe('MonthlyChart', () => {
  it('names every month and its amounts for screen readers and in the table', () => {
    render(<MonthlyChart months={months} currency="idr" />);
    expect(screen.getByRole('img', { name: /Nov 2026: ditagih Rp\s1\.500\.000, diterima Rp\s400\.000/ })).toBeInTheDocument();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[2]).toHaveTextContent(/Des 2026Rp\s0Rp\s600\.000/);
  });

  it('shows a tooltip for the focused month', () => {
    render(<MonthlyChart months={months} currency="idr" />);
    fireEvent.focus(screen.getByRole('img', { name: /^Des 2026/ }));
    expect(screen.getByRole('presentation')).toHaveTextContent(/Rp\s600\.000Diterima/);
  });

  it('says so when there is nothing to chart', () => {
    render(<MonthlyChart months={[{ month: '2026-12', billed: 0, received: 0 }]} currency="idr" />);
    expect(screen.getByText('Belum ada tagihan pada rentang ini.')).toBeInTheDocument();
  });
});
