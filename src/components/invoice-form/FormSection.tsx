import { ReactNode, useId } from 'react';

interface FormSectionProps {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}

/** A titled part of the invoice form. */
const FormSection = ({ title, aside, children }: FormSectionProps) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-4 border-t border-neutral-100 pt-6 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-base font-semibold text-neutral-900">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
};

export default FormSection;
