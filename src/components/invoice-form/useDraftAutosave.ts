import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

const PREFIX = 'tagihin:invoice-draft:';
const DELAY_MS = 800;

export interface SavedDraft<T> {
  savedAt: string;
  values: T;
}

const read = <T,>(key: string): SavedDraft<T> | null => {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as SavedDraft<T>) : null;
  } catch {
    return null;
  }
};

/**
 * Keeps unsaved form input in localStorage, so closing the tab or losing the
 * connection does not lose it. Saving starts after the first change; a draft
 * left from an earlier visit is offered back (`pending`) rather than applied.
 */
export const useDraftAutosave = <T extends FieldValues>(form: UseFormReturn<T>, key: string | null) => {
  const [pending, setPending] = useState<SavedDraft<T> | null>(() => (key ? read<T>(key) : null));
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!key) return;
    const sub = form.watch(() => {
      if (!form.formState.isDirty) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        try {
          window.localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: new Date().toISOString(), values: form.getValues() }));
        } catch {
          // Storage full or blocked: autosave is best effort.
        }
      }, DELAY_MS);
    });
    return () => {
      sub.unsubscribe();
      clearTimeout(timer.current);
    };
  }, [form, key]);

  /** Forget the stored draft (after saving the invoice, or when discarded). */
  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setPending(null);
    if (key) window.localStorage.removeItem(PREFIX + key);
  }, [key]);

  const restore = useCallback(() => {
    if (!pending) return;
    form.reset(pending.values, { keepDefaultValues: true });
    setPending(null);
  }, [form, pending]);

  return { pending, restore, discard: clear, clear };
};
