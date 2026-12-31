import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetGoogleAccess, GoogleSheetsError, hasGoogleAccess, readRows, readTabs } from './googleSheets';

const allow = (uid: string, expiresAt = Date.now() + 60_000) =>
  sessionStorage.setItem('tagihin:google-token', JSON.stringify({ uid, token: 'tok', expiresAt }));
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const codeOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e instanceof GoogleSheetsError ? e.code : 'other'));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('googleSheets', () => {
  it('keeps access per user and only while it lasts', () => {
    allow('u1');
    expect(hasGoogleAccess('u1')).toBe(true);
    expect(hasGoogleAccess('u2')).toBe(false);
    allow('u1', Date.now() - 1);
    expect(hasGoogleAccess('u1')).toBe(false);
    allow('u1');
    forgetGoogleAccess();
    expect(hasGoogleAccess('u1')).toBe(false);
  });

  it('reads tabs and rows, with quotes in a tab name escaped and dates as numbers', async () => {
    allow('u1');
    fetchMock
      .mockResolvedValueOnce(
        reply(200, { sheets: [{ properties: { title: 'Pesanan' } }, { properties: { title: 'Grafik', sheetType: 'OBJECT' } }, { properties: { title: "Rina's" } }] })
      )
      .mockResolvedValueOnce(reply(200, { valueRanges: [{ values: [['Waktu', 'Nama']] }, {}] }))
      .mockResolvedValueOnce(reply(200, { values: [['Waktu'], [46387.5]] }));
    expect(await readTabs('u1', 'abc')).toEqual([{ title: 'Pesanan', header: ['Waktu', 'Nama'] }, { title: "Rina's", header: [] }]);
    expect(new URL(fetchMock.mock.calls[1][0]).searchParams.getAll('ranges')).toEqual(["'Pesanan'!1:1", "'Rina''s'!1:1"]);
    expect(await readRows('u1', 'abc', "Rina's")).toEqual([['Waktu'], [46387.5]]);
    const url = new URL(fetchMock.mock.calls[2][0]);
    expect(decodeURIComponent(url.pathname)).toBe("/v4/spreadsheets/abc/values/'Rina''s'");
    expect(url.searchParams.get('dateTimeRenderOption')).toBe('SERIAL_NUMBER');
    // The token travels in a header, never in the address.
    expect(url.search).not.toContain('tok');
    expect(fetchMock.mock.calls[2][1].headers).toEqual({ Authorization: 'Bearer tok' });
  });

  it('tells apart what the user can do about a failure', async () => {
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('expired');
    expect(fetchMock).not.toHaveBeenCalled();
    allow('u1');
    fetchMock.mockResolvedValueOnce(reply(404, {}));
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('no-access');
    fetchMock.mockResolvedValueOnce(reply(403, { error: { status: 'PERMISSION_DENIED', message: 'Google Sheets API has not been used in project 1' } }));
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('failed');
    fetchMock.mockResolvedValueOnce(reply(400, { error: { message: 'Unable to parse range' } }));
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('no-tab');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('failed');
    fetchMock.mockResolvedValueOnce(reply(401, {}));
    expect(await codeOf(readRows('u1', 'abc', 'x'))).toBe('expired');
    expect(hasGoogleAccess('u1')).toBe(false);
  });
});
