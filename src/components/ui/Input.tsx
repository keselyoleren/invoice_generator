import { forwardRef, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { controlClasses } from './styles';
import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Icon or text inside the field, on the left (e.g. a search icon). */
  leading?: ReactNode;
  /** Something inside the field on the right (e.g. a show-password button). */
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({ className, leading, trailing, ...rest }, ref) => {
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  if (!leading && !trailing) return <input ref={ref} className={controlClasses(invalid, className)} {...rest} />;
  return (
    <div className="relative">
      {leading && (
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-neutral-400">{leading}</span>
      )}
      <input ref={ref} className={controlClasses(invalid, cn(leading ? 'pl-9' : undefined, trailing ? 'pr-11' : undefined, className))} {...rest} />
      {trailing && <span className="absolute inset-y-0 right-0 flex items-center">{trailing}</span>}
    </div>
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...rest }, ref) => {
    const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
    return <textarea ref={ref} rows={rows} className={controlClasses(invalid, className)} {...rest} />;
  }
);
Textarea.displayName = 'Textarea';

/**
 * A native select (the most usable picker on phones), styled like the inputs.
 * For a searchable list use Combobox.
 */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...rest }, ref) => {
    const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
    return (
      <div className="relative">
        <select ref={ref} className={controlClasses(invalid, cn('appearance-none pr-9', className))} {...rest}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
      </div>
    );
  }
);
Select.displayName = 'Select';
