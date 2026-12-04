import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react';
import { Link, LinkProps } from 'react-router-dom';
import { buttonClasses, ButtonStyleOptions } from './styles';
import { Spinner } from './Spinner';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleOptions {
  /** Shows a spinner and disables the button. */
  loading?: boolean;
  /** Icon before the label (hidden from screen readers). */
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, fullWidth, className, loading = false, icon, disabled, type = 'button', children, ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Spinner /> : icon && <span aria-hidden="true" className="inline-flex">{icon}</span>}
      {children}
    </button>
  )
);
Button.displayName = 'Button';

export interface ButtonLinkProps extends LinkProps, ButtonStyleOptions {
  icon?: ReactNode;
}

/** A router link that looks like a button. */
export const ButtonLink = ({ variant, size, fullWidth, className, icon, children, ...rest }: ButtonLinkProps) => (
  <Link className={buttonClasses({ variant, size, fullWidth, className })} {...rest}>
    {icon && <span aria-hidden="true" className="inline-flex">{icon}</span>}
    {children}
  </Link>
);
