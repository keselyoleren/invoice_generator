import { cloneElement, isValidElement, ReactElement, ReactNode, useId } from 'react';
import { labelClasses } from './styles';

interface FieldProps {
  label: ReactNode;
  /** Shown under the control; also announced with it. */
  hint?: ReactNode;
  error?: ReactNode;
  /** Something next to the label, e.g. a "Lupa password?" link. */
  labelAside?: ReactNode;
  /** Adds "(opsional)" after the label. */
  optional?: boolean;
  className?: string;
  /** One control; gets id, aria-describedby and aria-invalid. */
  children: ReactElement;
}

/** Label, control, hint and error, wired together for screen readers. */
export const Field = ({ label, hint, error, labelAside, optional, className, children }: FieldProps) => {
  const autoId = useId();
  const childProps = isValidElement(children) ? (children.props as { id?: string }) : {};
  const id = childProps.id ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={labelClasses}>
          {label} {optional && <span className="font-normal text-neutral-400">(opsional)</span>}
        </label>
        {labelAside}
      </div>
      <div className="mt-1">
        {cloneElement(children as ReactElement<Record<string, unknown>>, {
          id,
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
        })}
      </div>
      {hint && <p id={hintId} className="mt-1 text-xs text-neutral-500">{hint}</p>}
      {error && <p id={errorId} className="mt-1 text-xs font-medium text-danger-700">{error}</p>}
    </div>
  );
};
