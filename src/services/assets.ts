import { collection, doc, DocumentReference, Firestore, getDoc } from 'firebase/firestore';

/**
 * Images (logos) are stored once as immutable documents in
 * `organizations/{orgId}/assets/{assetId}` and referenced from the workspace and
 * invoices as `asset:{orgId}/{assetId}`. Changing the logo creates a new asset,
 * so old invoices keep showing the logo they were made with.
 */
export const ASSET_PREFIX = 'asset:';
/** Upper bound for a stored data URL; rules enforce the same limit. */
export const ASSET_MAX_CHARS = 450_000;

/** What an image asset is for: the business logo, the QRIS payment code (F4-02), the signature or the company stamp (F4-03). */
export type AssetKind = 'logo' | 'qris' | 'signature' | 'stamp';

export interface Asset {
  kind: AssetKind;
  dataUrl: string;
  contentType: string;
  createdAt: string;
  createdBy: string;
}

export const isAssetRef = (src: string | undefined | null): src is string => !!src && src.startsWith(ASSET_PREFIX);
export const isDataUrl = (src: string | undefined | null): src is string => !!src && src.startsWith('data:');

export const makeAssetRef = (orgId: string, assetId: string) => `${ASSET_PREFIX}${orgId}/${assetId}`;

export const parseAssetRef = (ref: string): { orgId: string; assetId: string } | null => {
  if (!isAssetRef(ref)) return null;
  const [orgId, assetId, ...rest] = ref.slice(ASSET_PREFIX.length).split('/');
  return orgId && assetId && rest.length === 0 ? { orgId, assetId } : null;
};

export const assetPath = (orgId: string, assetId: string) => `organizations/${orgId}/assets/${assetId}`;

const KIND_NAMES: Record<AssetKind, string> = { logo: 'Logo', qris: 'Gambar QRIS', signature: 'Tanda tangan', stamp: 'Cap' };

/** A new image asset ready to be written (e.g. in the same batch as the workspace update). */
export const prepareImageAsset = (
  db: Firestore,
  orgId: string,
  dataUrl: string,
  uid: string,
  kind: AssetKind
): { ref: string; docRef: DocumentReference; data: Asset } => {
  if (!isDataUrl(dataUrl)) throw new Error(`${KIND_NAMES[kind]} harus berupa gambar.`);
  if (dataUrl.length > ASSET_MAX_CHARS) throw new Error(`${KIND_NAMES[kind]} terlalu besar.`);
  const docRef = doc(collection(db, `organizations/${orgId}/assets`));
  const contentType = dataUrl.slice(5, dataUrl.indexOf(';')) || 'image/png';
  return {
    ref: makeAssetRef(orgId, docRef.id),
    docRef,
    data: { kind, dataUrl, contentType, createdAt: new Date().toISOString(), createdBy: uid },
  };
};

/** A new logo asset. */
export const prepareLogoAsset = (db: Firestore, orgId: string, dataUrl: string, uid: string) =>
  prepareImageAsset(db, orgId, dataUrl, uid, 'logo');

// Assets never change, so one fetch per session is enough.
const cache = new Map<string, Promise<string>>();
const resolved = new Map<string, string>();

/** Turns an image reference into something an <img> can show: asset refs are loaded, anything else is returned as is. */
export const resolveImageSrc = (db: Firestore, src: string | undefined | null): Promise<string> => {
  if (!src) return Promise.resolve('');
  if (!isAssetRef(src)) return Promise.resolve(src);
  const parsed = parseAssetRef(src);
  if (!parsed) return Promise.resolve('');

  let pending = cache.get(src);
  if (!pending) {
    pending = getDoc(doc(db, assetPath(parsed.orgId, parsed.assetId)))
      .then(snap => {
        const value = snap.exists() ? (snap.data() as Asset).dataUrl : '';
        resolved.set(src, value);
        return value;
      })
      .catch(error => {
        cache.delete(src);
        console.error('Failed to load image asset', src, error);
        return '';
      });
    cache.set(src, pending);
  }
  return pending;
};

/** Synchronous lookup: the displayable src if known now, otherwise undefined (still loading). */
export const peekResolvedImageSrc = (src: string | undefined | null): string | undefined => {
  if (!src) return '';
  if (!isAssetRef(src)) return src;
  return resolved.get(src);
};

/** For tests. */
export const clearAssetCache = () => {
  cache.clear();
  resolved.clear();
};
