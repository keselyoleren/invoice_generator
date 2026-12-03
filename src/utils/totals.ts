import type { InvoiceFormData } from '../types/invoice';

export interface InvoiceTotals {
  subtotal: number;
  taxTotal: number;
  total: number;
  downPaymentPercentage: number;
  downPaymentAmount: number;
  balanceDue: number;
}

type TotalsInput = Pick<
  InvoiceFormData,
  'items' | 'status' | 'downPaymentMode' | 'downPaymentPercentage' | 'downPaymentAmount'
>;

/**
 * Subtotal, tax and total from the line items, plus the down payment and the
 * balance still due. A down payment only applies when the status is `Dp`;
 * it is clamped to 0–100% of the total.
 */
export const calculateTotals = (data: TotalsInput): InvoiceTotals => {
  const subtotal = data.items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const taxTotal = data.items.reduce((sum, item) => {
    const itemTotal = item.quantity * item.price;
    return sum + (itemTotal * (item.tax || 0)) / 100;
  }, 0);
  const total = subtotal + taxTotal;

  let downPaymentPercentage = data.downPaymentPercentage || 0;
  let downPaymentAmount = data.downPaymentAmount || 0;

  if (data.status === 'Dp') {
    if (data.downPaymentMode === 'amount') {
      downPaymentAmount = Math.min(Math.max(downPaymentAmount, 0), total);
      downPaymentPercentage = total > 0 ? (downPaymentAmount / total) * 100 : 0;
    } else {
      downPaymentPercentage = Math.min(Math.max(downPaymentPercentage, 0), 100);
      downPaymentAmount = (total * downPaymentPercentage) / 100;
    }
  } else {
    downPaymentPercentage = 0;
    downPaymentAmount = 0;
  }

  const balanceDue = Math.max(total - downPaymentAmount, 0);

  return { subtotal, taxTotal, total, downPaymentPercentage, downPaymentAmount, balanceDue };
};
