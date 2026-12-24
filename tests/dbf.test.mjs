import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTable, csvLine, parseDbf, rowReader, textDecoder } from '../src/lib/dbf.ts';

const file = (name) => {
  const b = readFileSync(new URL(`../public/samples/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

// The sample was written by the Python dbf package; the expected values were read back with dbfread.
test('reads a Visual FoxPro table with memos, nulls and deleted rows', () => {
  const table = parseDbf(file('invoices.dbf'));
  assert.equal(table.rows, 120);
  assert.equal(table.codePage, 'windows-1252');
  assert.deepEqual(table.fields.map((f) => f.type).join(''), 'CCDDNYLTIBM');

  const read = rowReader(table, table.codePage, new DataView(file('invoices.fpt')));
  const rows = Array.from({ length: table.rows }, (_, i) => read(i));
  assert.deepEqual(rows.flatMap((r, i) => (r.deleted ? [i] : [])), [3, 40, 77]);

  const [no, customer, date, due, amount, , paid, paidAt, lines, rate, notes] = rows[1].values;
  assert.deepEqual([no, customer, date, due, paid, paidAt, lines, rate], ['INV-4101', 'Årsta Papper AB', '1998-03-13', '1998-04-12', true, '1998-03-13 14:30:01', '2', '1.015625']);
  assert.match(amount, /^\d+\.\d\d$/);
  assert.equal(notes ?? '', '');
  assert.equal(rows[0].values[10], 'Paid late twice.\r\nCall before the 5th.');
  assert.equal(rows[0].values[3], null); // an empty date
  assert.equal(rows[0].values[7], null); // an empty datetime
  assert.equal(rows[9].values[2], null); // a real null, from the hidden flags column
  assert.equal(rows[6].values[4], '-125.50');

  const pennies = rows.filter((r) => !r.deleted).reduce((sum, r) => sum + Math.round(Number(r.values[4]) * 100), 0);
  assert.equal(pennies, 100978877);
  // Currency is an exact integer count of ten-thousandths: 17.5% of the amount on every row but the edited one
  assert.ok(rows.every((r, i) => i === 6 || Math.abs(Number(r.values[5]) - Number(r.values[4]) * 0.175) < 0.0001));
});

test('a missing memo file gives nulls, not a crash', () => {
  const table = parseDbf(file('invoices.dbf'));
  assert.equal(rowReader(table, table.codePage)(0).values[10], null);
});

// One Varchar(10) that can be null: bit 0 says "shorter than its width", bit 1 says "null"
test('reads varchar lengths and nulls from the hidden flags column', () => {
  const header = 32 + 64 + 1, record = 1 + 10 + 1;
  const bytes = new Uint8Array(header + record * 3).fill(0);
  const view = new DataView(bytes.buffer);
  const put = (at, text) => bytes.set(new TextEncoder().encode(text), at);
  bytes[0] = 0x32; bytes[29] = 0x03;
  view.setUint32(4, 3, true); view.setUint16(8, header, true); view.setUint16(10, record, true);
  put(32, 'CITY'); put(43, 'V'); bytes[48] = 10; bytes[50] = 2;
  put(64, '_NullFlags'); put(75, '0'); bytes[80] = 1; bytes[82] = 5;
  bytes[96] = 0x0d;
  put(header, ' Doha'); bytes[header + 10] = 4; bytes[header + 11] = 0b01;
  put(header + record, ' Casablanca');
  bytes[header + record * 2] = 0x20; bytes[header + record * 2 + 11] = 0b10;
  const table = parseDbf(bytes.buffer);
  const read = rowReader(table, table.codePage);
  assert.deepEqual([0, 1, 2].map((i) => read(i).values), [['Doha'], ['Casablanca'], [null]]);
});

// A table with one row of zeros, from [name, type, width, decimals] fields
const small = (version, fields) => {
  const header = 32 + 32 * fields.length + 1, record = 1 + fields.reduce((sum, f) => sum + f[2], 0);
  const bytes = new Uint8Array(header + record);
  const view = new DataView(bytes.buffer);
  bytes[0] = version;
  view.setUint32(4, 1, true); view.setUint16(8, header, true); view.setUint16(10, record, true);
  fields.forEach(([name, type, width, decimals = 0], i) => {
    bytes.set(new TextEncoder().encode(name), 32 + 32 * i);
    bytes.set([type.charCodeAt(0), 0, 0, 0, 0, width, decimals], 43 + 32 * i);
  });
  bytes[header - 1] = 0x0d;
  return bytes.buffer;
};

test('a damaged header is refused, not half read', () => {
  for (const [type, width] of [['T', 1], ['D', 1], ['I', 2], ['Y', 4], ['B', 4]]) assert.throws(() => parseDbf(small(0x30, [['A', type, width]])), /damaged/, type);
});

test('repeated and empty names become usable columns, and numerics leave room for traded decimals', () => {
  const sql = createTable(parseDbf(small(0x03, [['A', 'C', 0], ['A', 'C', 2], ['', 'N', 5, 2]])), 't', 'sqlserver');
  assert.equal(sql, 'CREATE TABLE [t] (\n    [a] nvarchar(1) NULL,\n    [a_2] nvarchar(2) NULL,\n    [field_3] decimal(7, 2) NULL\n);');
});

test('a preview reads only the start of a memo', () => {
  const table = parseDbf(file('invoices.dbf'));
  assert.equal(rowReader(table, table.codePage, new DataView(file('invoices.fpt')), 9)(0).values[10], 'Paid late');
});

test('rejects files that are not tables', () => {
  assert.throws(() => parseDbf(new TextEncoder().encode('%PDF-1.7 '.repeat(20)).buffer), /does not look like/);
  assert.throws(() => parseDbf(new ArrayBuffer(3)), /does not look like/);
});

test('CSV and SQL survive quotes, commas, nulls and brackets', () => {
  assert.equal(csvLine(['a,b', 'say "hi"', '', null, true, false, '1.50']), '"a,b","say ""hi""","",,1,0,1.50\r\n');
  const table = parseDbf(file('invoices.dbf'));
  const sql = createTable(table, 'odd]name', 'sqlserver');
  assert.match(sql, /^CREATE TABLE \[odd\]\]name\] \(/);
  assert.match(sql, /\[AMOUNT\] decimal\(14, 2\) NULL,/i);
  assert.match(sql, /\[NOTES\] nvarchar\(max\) NULL\n\);$/i);
  assert.match(createTable(table, 'invoices', 'postgresql'), /"vat" numeric\(19, 4\) NULL,/);
  assert.equal(textDecoder('cp437')(new Uint8Array([0x81, 0x41, 0xff])), 'üA\u00a0');
});
