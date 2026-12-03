import { useEffect, useState } from 'react';
import { db } from '../config/firebase';
import { peekResolvedImageSrc, resolveImageSrc } from '../services/assets';

/**
 * Displayable src for a stored image reference (asset ref, data URL or URL).
 * Returns '' while an asset is still loading or when it cannot be found.
 */
export const useImageSrc = (src: string | undefined | null): string => {
  const [value, setValue] = useState(() => peekResolvedImageSrc(src) ?? '');

  useEffect(() => {
    let active = true;
    const known = peekResolvedImageSrc(src);
    if (known !== undefined) {
      setValue(known);
      return;
    }
    setValue('');
    resolveImageSrc(db, src).then(v => active && setValue(v));
    return () => {
      active = false;
    };
  }, [src]);

  return value;
};
