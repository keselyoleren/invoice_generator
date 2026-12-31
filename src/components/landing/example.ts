import { formatCurrency } from '../../utils/format';

/** The one job the landing page follows: Studio Senja billing PT Arunika Kreasi. */
export const EXAMPLE = {
  business: 'Studio Senja',
  client: 'PT Arunika Kreasi',
  contact: 'Bu Rina',
  number: 'INV/2026/12/0007',
  total: 12_500_000,
  dp: 6_250_000,
  /** Monday 21 December 2026: the settlement is due. */
  due: '21 Des 2026',
  dueLong: '21 Desember 2026',
};

export const rp = (n: number) => formatCurrency(n, 'idr');
