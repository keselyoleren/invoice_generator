import type { Cell } from '../utils/sheetOrders';

/**
 * Reading a Google Sheet the user picks, straight from the browser: Google
 * Identity Services for access, Google Picker to choose the file, the Sheets
 * API to read it. The scope covers only files picked in this app, so the app
 * never sees the rest of the user's Drive.
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
/** The Firebase web key also works for the Picker, unless it is restricted to other APIs. */
const API_KEY = import.meta.env.VITE_GOOGLE_PICKER_API_KEY || import.meta.env.VITE_FIREBASE_API_KEY || '';
/** The Cloud project number, which Firebase calls the sender ID. */
const APP_ID = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '';

export const googleSheetsConfigured = () => !!CLIENT_ID;

/** `code` says what the user can do about it; `message` is ready to show. */
export class GoogleSheetsError extends Error {
  constructor(
    public readonly code: 'cancelled' | 'popup' | 'expired' | 'no-access' | 'no-tab' | 'failed',
    message: string
  ) {
    super(message);
    this.name = 'GoogleSheetsError';
  }
}

// ---- The parts of Google's scripts used here -------------------------------------

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}
interface PickerData {
  action: string;
  docs?: { id: string; name: string }[];
}
interface PickerBuilder {
  addView: (view: unknown) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setAppId: (id: string) => PickerBuilder;
  setLocale: (locale: string) => PickerBuilder;
  setTitle: (title: string) => PickerBuilder;
  setCallback: (callback: (data: PickerData) => void) => PickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
}
interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        prompt: string;
        callback: (response: TokenResponse) => void;
        error_callback: (error: { type?: string }) => void;
      }) => { requestAccessToken: () => void };
    };
  };
  picker: { PickerBuilder: new () => PickerBuilder; ViewId: { SPREADSHEETS: string } };
}
const globals = window as unknown as {
  google?: GoogleGlobal;
  gapi?: { load: (name: string, options: { callback: () => void; onerror: () => void }) => void };
};

const scripts = new Map<string, Promise<void>>();
const loadScript = (src: string) => {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        // Forget it, so the next click tries again.
        scripts.delete(src);
        el.remove();
        reject(new GoogleSheetsError('failed', 'Tidak bisa memuat layanan Google. Periksa koneksi atau pemblokir iklan, lalu coba lagi.'));
      };
      document.head.append(el);
    });
    scripts.set(src, loading);
  }
  return loading;
};

const loadPicker = async () => {
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise<void>((resolve, reject) =>
    globals.gapi!.load('picker', {
      callback: resolve,
      onerror: () => reject(new GoogleSheetsError('failed', 'Tidak bisa memuat pemilih file Google. Coba lagi.')),
    })
  );
};

/** Loads Google's scripts ahead of the click: a popup opened too long after one is blocked. */
export const preloadGoogle = () => loadScript('https://accounts.google.com/gsi/client').catch(() => {});

// ---- Access ----------------------------------------------------------------------

/** Kept for this browser tab only, so a reload within the hour does not ask again. */
const TOKEN_KEY = 'tagihin:google-token';

interface StoredToken {
  uid: string;
  token: string;
  expiresAt: number;
}

const readToken = (uid: string): StoredToken | null => {
  try {
    const stored = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as StoredToken | null;
    return stored && stored.uid === uid && stored.expiresAt > Date.now() ? stored : null;
  } catch {
    return null;
  }
};

export const hasGoogleAccess = (uid: string) => !!readToken(uid);

export const forgetGoogleAccess = () => {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage is blocked: nothing was kept.
  }
};

/**
 * Asks Google for access, in a popup, so call it from a click. After the first
 * time Google does not ask for permission again and the popup closes by itself.
 */
export const requestGoogleAccess = async (uid: string): Promise<void> => {
  await loadScript('https://accounts.google.com/gsi/client');
  const response = await new Promise<TokenResponse>((resolve, reject) => {
    globals
      .google!.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        prompt: '',
        callback: resolve,
        error_callback: error =>
          reject(
            error.type === 'popup_failed_to_open'
              ? new GoogleSheetsError('popup', 'Jendela Google diblokir browser. Izinkan pop-up untuk situs ini, lalu coba lagi.')
              : new GoogleSheetsError('cancelled', 'Belum terhubung ke Google.')
          ),
      })
      .requestAccessToken();
  });
  if (response.error === 'access_denied') throw new GoogleSheetsError('cancelled', 'Belum terhubung ke Google.');
  if (!response.access_token) throw new GoogleSheetsError('failed', 'Google menolak permintaan akses. Coba lagi.');
  if (!(response.scope ?? '').split(' ').includes(SCOPE)) {
    throw new GoogleSheetsError('cancelled', 'Centang izin akses file Google Drive supaya sheet bisa dibaca.');
  }
  // A minute early, so a request never starts with a token about to expire.
  const expiresAt = Date.now() + (Number(response.expires_in) || 3600) * 1000 - 60_000;
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ uid, token: response.access_token, expiresAt } satisfies StoredToken));
};

const accessToken = (uid: string): string => {
  const stored = readToken(uid);
  if (!stored) throw new GoogleSheetsError('expired', 'Sambungkan lagi ke Google untuk membaca pesanan.');
  return stored.token;
};

// ---- Picking and reading -----------------------------------------------------------

/** Lets the user choose a spreadsheet; null when they close the picker. */
export const pickSpreadsheet = async (uid: string): Promise<{ id: string; name: string } | null> => {
  await loadPicker();
  const token = accessToken(uid);
  const { picker } = globals.google!;
  return new Promise(resolve => {
    new picker.PickerBuilder()
      .addView(picker.ViewId.SPREADSHEETS)
      .setOAuthToken(token)
      .setDeveloperKey(API_KEY)
      .setAppId(APP_ID)
      .setLocale('id')
      .setTitle('Pilih sheet hasil Google Form')
      .setCallback(data => {
        if (data.action === 'picked' && data.docs?.[0]) resolve({ id: data.docs[0].id, name: data.docs[0].name });
        else if (data.action === 'cancel') resolve(null);
      })
      .build()
      .setVisible(true);
  });
};

const get = async <T>(uid: string, path: string, params: [string, string][]): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${path}?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${accessToken(uid)}` },
    });
  } catch (error) {
    if (error instanceof GoogleSheetsError) throw error;
    throw new GoogleSheetsError('failed', 'Tidak bisa menghubungi Google Sheets. Periksa koneksi Anda.');
  }
  if (res.ok) return (await res.json()) as T;
  const detail = ((await res.json().catch(() => null)) as { error?: { message?: string; status?: string } } | null)?.error;
  console.error('Google Sheets', res.status, detail?.message);
  if (res.status === 401) {
    forgetGoogleAccess();
    throw new GoogleSheetsError('expired', 'Sambungkan lagi ke Google untuk membaca pesanan.');
  }
  if (res.status === 400) throw new GoogleSheetsError('no-tab', 'Tab pesanan tidak ditemukan di sheet. Atur ulang sambungannya.');
  if (res.status === 404 || (res.status === 403 && detail?.status === 'PERMISSION_DENIED' && !/API/.test(detail.message ?? ''))) {
    throw new GoogleSheetsError('no-access', 'Akun Google ini belum punya akses ke sheet pesanan. Pilih ulang sheet-nya.');
  }
  throw new GoogleSheetsError('failed', 'Google Sheets sedang tidak bisa dibaca. Coba lagi sebentar lagi.');
};

const VALUES: [string, string][] = [
  ['valueRenderOption', 'UNFORMATTED_VALUE'],
  // Numbers instead of text: a date never depends on the sheet's language.
  ['dateTimeRenderOption', 'SERIAL_NUMBER'],
];

const quoted = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

/** The tabs of a spreadsheet with their first row. */
export const readTabs = async (uid: string, spreadsheetId: string): Promise<{ title: string; header: Cell[] }[]> => {
  const id = encodeURIComponent(spreadsheetId);
  const { sheets = [] } = await get<{ sheets?: { properties: { title: string; sheetType?: string } }[] }>(uid, id, [
    ['fields', 'sheets.properties(title,sheetType)'],
  ]);
  const titles = sheets.filter(s => (s.properties.sheetType ?? 'GRID') === 'GRID').map(s => s.properties.title);
  if (!titles.length) return [];
  const { valueRanges = [] } = await get<{ valueRanges?: { values?: Cell[][] }[] }>(uid, `${id}/values:batchGet`, [
    ...titles.map((t): [string, string] => ['ranges', `${quoted(t)}!1:1`]),
    ...VALUES,
  ]);
  return titles.map((title, i) => ({ title, header: valueRanges[i]?.values?.[0] ?? [] }));
};

/** All rows of a tab, the titles first. */
export const readRows = async (uid: string, spreadsheetId: string, tab: string): Promise<Cell[][]> => {
  const range = encodeURIComponent(quoted(tab));
  const { values = [] } = await get<{ values?: Cell[][] }>(uid, `${encodeURIComponent(spreadsheetId)}/values/${range}`, VALUES);
  return values;
};
