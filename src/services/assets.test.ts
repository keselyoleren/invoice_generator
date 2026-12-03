import { describe, expect, it } from 'vitest';
import { isAssetRef, isDataUrl, makeAssetRef, parseAssetRef, peekResolvedImageSrc } from './assets';

describe('asset references', () => {
  it('round-trips', () => {
    const ref = makeAssetRef('org1', 'abc');
    expect(ref).toBe('asset:org1/abc');
    expect(isAssetRef(ref)).toBe(true);
    expect(parseAssetRef(ref)).toEqual({ orgId: 'org1', assetId: 'abc' });
  });

  it('rejects malformed refs and other values', () => {
    expect(parseAssetRef('asset:org1')).toBeNull();
    expect(parseAssetRef('asset:org1/a/b')).toBeNull();
    expect(parseAssetRef('/img/logo.png')).toBeNull();
    expect(isAssetRef('data:image/png;base64,AA')).toBe(false);
    expect(isDataUrl('data:image/png;base64,AA')).toBe(true);
  });

  it('passes non-asset sources through synchronously', () => {
    expect(peekResolvedImageSrc('/img/logo.png')).toBe('/img/logo.png');
    expect(peekResolvedImageSrc('')).toBe('');
    expect(peekResolvedImageSrc('asset:org1/unknown')).toBeUndefined();
  });
});
