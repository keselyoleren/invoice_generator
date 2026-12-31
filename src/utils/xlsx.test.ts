import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { buildXlsx, columnLetter, excelDate, sheetName, xmlText } from './xlsx';

const parts = (bytes: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(bytes)).map(([k, v]) => [k, strFromU8(v)]));

describe('xlsx', () => {
  it('writes a workbook Excel can open: parts, sheets, styles', () => {
    const files = parts(
      buildXlsx([
        { name: 'Invoice', columns: [{ header: 'Nomor' }, { header: 'Total', type: 'money' }], rows: [['INV-1', 1500000]] },
        { name: 'Pelanggan', columns: [{ header: 'Nama' }], rows: [] },
      ])
    );
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    expect(files['xl/workbook.xml']).toContain('<sheet name="Invoice" sheetId="1" r:id="rId1"/>');
    expect(files['xl/workbook.xml']).toContain('<sheet name="Pelanggan" sheetId="2" r:id="rId2"/>');
    expect(files['xl/worksheets/sheet1.xml']).toContain('<c r="B2" s="3"><v>1500000</v></c>');
    expect(files['xl/worksheets/sheet1.xml']).toContain('state="frozen"');
    expect(files['xl/worksheets/sheet1.xml']).toContain('<autoFilter ref="A1:B2"/>');
  });

  it('stores dates as dates, keeps odd values as text and never writes formulas', () => {
    const sheet = parts(
      buildXlsx([
        {
          name: 'S',
          columns: [{ header: 'Tanggal', type: 'date' }, { header: 'Jumlah', type: 'number' }, { header: 'Teks' }],
          rows: [
            ['2026-12-07', 3, '=HYPERLINK("http://x")'],
            ['besok', 'tiga', 'A & B <c>'],
            [null, undefined, ''],
          ],
        },
      ])
    )['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain(`<c r="A2" s="2"><v>${excelDate('2026-12-07')}</v></c>`);
    expect(sheet).toContain('<c r="B2" s="4"><v>3</v></c>');
    expect(sheet).toContain('<c r="C2" t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;http://x&quot;)</t></is></c>');
    expect(sheet).not.toContain('<f>');
    expect(sheet).toContain('<t xml:space="preserve">besok</t>');
    expect(sheet).toContain('<t xml:space="preserve">tiga</t>');
    expect(sheet).toContain('A &amp; B &lt;c&gt;');
    expect(sheet).toContain('<row r="4"></row>');
  });

  it('helps with names, letters, dates and text', () => {
    expect(excelDate('1900-03-01')).toBe(61);
    expect(excelDate('2026-12-07')).toBe(46363);
    expect(excelDate('7 Des')).toBeNull();
    expect([0, 25, 26, 51, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AZ', 'ZZ', 'AAA']);
    const taken = new Set<string>();
    expect(sheetName('Invoice', taken)).toBe('Invoice');
    expect(sheetName('invoice', taken)).toBe('invoice 2');
    expect(sheetName('a/b:c', taken)).toBe('a b c');
    expect(sheetName('x'.repeat(40), taken)).toHaveLength(31);
    expect(xmlText('a\u0001b"')).toBe('ab&quot;');
  });
});
