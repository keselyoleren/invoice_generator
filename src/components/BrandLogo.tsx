import { BRAND } from '../config/brand';

interface BrandMarkProps {
  className?: string;
}

/** The logo mark: a paid receipt. Same drawing as public/favicon.svg. */
export const BrandMark = ({ className = 'h-8 w-8' }: BrandMarkProps) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="14" className="fill-primary" />
    <path d="M21 13h22a3 3 0 0 1 3 3v35l-4.67-3-4.66 3L32 48l-4.67 3-4.66-3L18 51V16a3 3 0 0 1 3-3z" fill="#fff" />
    <path
      d="M24.5 31.5l5.5 5.5 10-11"
      fill="none"
      className="stroke-primary"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface BrandLogoProps {
  /** Size of the mark; the name scales with the text size of the parent. */
  markClassName?: string;
  className?: string;
}

/** Mark + product name (the wordmark). */
const BrandLogo = ({ markClassName = 'h-8 w-8', className = '' }: BrandLogoProps) => (
  <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight text-primary-900 ${className}`}>
    <BrandMark className={markClassName} />
    <span>{BRAND.name}</span>
  </span>
);

export default BrandLogo;
