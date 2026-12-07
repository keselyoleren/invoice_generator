import { formatCurrency } from '../../utils/format';

/** The one job the landing page follows: Studio Senja billing PT Arunika Kreasi. */
export const EXAMPLE = {
  business: 'Studio Senja',
  client: 'PT Arunika Kreasi',
  contact: 'Bu Rina',
  number: 'INV/2026/12/0007',
  total: 12_500_000,
  dp: 6_250_000,
};

export const rp = (n: number) => formatCurrency(n, 'idr');
