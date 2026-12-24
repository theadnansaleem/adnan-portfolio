// Reads FoxPro and dBase tables (.dbf plus the .fpt memo file) from bytes, in the browser or in Node.
// Layout: https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/st4a0s68(v=vs.80)

export interface DbfField {
  name: string;
  type: string;
  length: number;
  decimals: number;
  nullable: boolean;
  binary: boolean;
  offset: number;
  /** Bits in the hidden _NullFlags column, when the field has them */
  nullBit?: number;
  varBit?: number;
}

export interface DbfTable {
  version: number;
  /** Rows actually present in the file, flagged ones included */
  rows: number;
  /** Rows the header claims, when that differs from what the file holds */
  headerRows: number;
  updated: string;
  codePage: string;
  /** False when the header has no code page mark this reader knows, so codePage is a guess */
  codePageKnown: boolean;
  fields: DbfField[];
  headerLength: number;
  recordLength: number;
  bytes: DataView;
  nullFlags?: DbfField;
}

/** Text and numbers stay strings, so no digit is lost on the way to a CSV. */
export type DbfValue = string | boolean | null;

// DOS code pages TextDecoder does not know: the characters for bytes 128 to 255
const DOS: Record<string, string> = {
  cp437: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  cp850: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0',
  cp852: 'ÇüéâäůćçłëŐőîŹÄĆÉĹĺôöĽľŚśÖÜŤťŁ×čáíóúĄąŽžĘę¬źČş«»░▒▓│┤ÁÂĚŞ╣║╗╝Żż┐└┴┬├─┼Ăă╚╔╩╦╠═╬¤đĐĎËďŇÍÎě┘┌█▄ŢŮ▀ÓßÔŃńňŠšŔÚŕŰýÝţ´\u00ad˝˛ˇ˘§÷¸°¨˙űŘř■\u00a0',
};

/** Code page names this reader can decode, for a picker. */
export const CODE_PAGES = [
  'windows-1252', 'windows-1250', 'windows-1251', 'windows-1253', 'windows-1254', 'windows-1255', 'windows-1256', 'windows-1257', 'windows-874',
  'cp437', 'cp850', 'cp852', 'ibm866', 'shift_jis', 'gbk', 'euc-kr', 'big5', 'utf-8',
];

// Header byte 29, the code page mark
const MARKS: Record<number, string> = {
  0x01: 'cp437', 0x02: 'cp850', 0x03: 'windows-1252', 0x57: 'windows-1252', 0x64: 'cp852', 0x65: 'ibm866', 0x78: 'big5', 0x79: 'euc-kr',
  0x7a: 'gbk', 0x7b: 'shift_jis', 0x7c: 'windows-874', 0x7d: 'windows-1255', 0x7e: 'windows-1256', 0xc8: 'windows-1250', 0xc9: 'windows-1251',
  0xca: 'windows-1254', 0xcb: 'windows-1253', 0xcc: 'windows-1257',
};

export function textDecoder(codePage: string): (bytes: Uint8Array) => string {
  const high = DOS[codePage];
  if (high) return (bytes) => Array.from(bytes, (b) => (b < 128 ? String.fromCharCode(b) : high[b - 128])).join('');
  const decoder = new TextDecoder(codePage);
  return (bytes) => decoder.decode(bytes);
}

// Fixed-width types: a narrower field means a damaged header, and reading it would run past the record
const MIN_WIDTH: Record<string, number> = { D: 8, T: 8, Y: 8, I: 4, '+': 4, L: 1 };

const VERSIONS = new Set([0x02, 0x03, 0x30, 0x31, 0x32, 0x43, 0x63, 0x83, 0x8b, 0xcb, 0xf5, 0xfb]);

export function parseDbf(buffer: ArrayBuffer): DbfTable {
  const bytes = new DataView(buffer);
  const version = buffer.byteLength > 32 ? bytes.getUint8(0) : 0;
  if (!VERSIONS.has(version)) throw new Error('This does not look like a FoxPro or dBase table.');
  const headerRows = bytes.getUint32(4, true);
  const headerLength = bytes.getUint16(8, true);
  const recordLength = bytes.getUint16(10, true);
  if (headerLength < 65 || headerLength > buffer.byteLength || recordLength < 2) throw new Error('The table header is damaged: its lengths do not fit the file.');

  const fields: DbfField[] = [];
  const ascii = new TextDecoder('windows-1252');
  const visualFoxPro = version >= 0x30 && version <= 0x32;
  let offset = 1; // byte 0 of a record is the deletion flag
  let bit = 0;
  let nullFlags: DbfField | undefined;
  let damaged = false;
  const names = new Set<string>();
  // Damaged headers can leave a name empty or use it twice, and neither loads into a database
  const unique = (name: string) => {
    const base = name || `field_${names.size + 1}`;
    let free = base;
    for (let i = 2; names.has(free.toLowerCase()); i++) free = `${base}_${i}`;
    names.add(free.toLowerCase());
    return free;
  };
  for (let at = 32; at + 32 <= headerLength && bytes.getUint8(at) !== 0x0d; at += 32) {
    const type = String.fromCharCode(bytes.getUint8(at + 11));
    const flags = visualFoxPro ? bytes.getUint8(at + 18) : 0;
    const decimals = bytes.getUint8(at + 17);
    const field: DbfField = {
      name: ascii.decode(new Uint8Array(buffer, at, 11)).split('\0')[0].trim(),
      type,
      // Clipper keeps the high byte of a long character field where the decimals go
      length: bytes.getUint8(at + 16) + (type === 'C' && !visualFoxPro ? decimals << 8 : 0),
      decimals: type === 'C' ? 0 : decimals,
      nullable: (flags & 2) !== 0,
      binary: (flags & 4) !== 0,
      offset,
    };
    offset += field.length;
    // Bits are handed out in field order: first "shorter than its width", then "is null"
    if (visualFoxPro && (type === 'V' || type === 'Q')) field.varBit = bit++;
    if (field.nullable) field.nullBit = bit++;
    if (type === '0' || flags & 1) nullFlags = field;
    else fields.push({ ...field, name: unique(field.name) });
    damaged ||= field.length < (type === 'B' && visualFoxPro ? 8 : MIN_WIDTH[type] ?? 0);
  }
  if (nullFlags && nullFlags.length * 8 < bit) damaged = true;
  if (damaged || fields.length === 0 || offset > recordLength) throw new Error('The table header is damaged: its fields do not fit the record length.');

  const present = Math.floor((buffer.byteLength - headerLength) / recordLength);
  const [yy, mm, dd] = [1, 2, 3].map((i) => bytes.getUint8(i));
  const codePage = MARKS[bytes.getUint8(29)];
  return {
    version,
    rows: Math.min(headerRows, present),
    headerRows,
    updated: mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 ? isoDate(yy + (yy < 80 ? 2000 : 1900), mm, dd) : '',
    codePage: codePage ?? 'windows-1252',
    codePageKnown: codePage !== undefined,
    fields, headerLength, recordLength, bytes, nullFlags,
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const isoDate = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Memo, General, Picture and Blob: the row holds a block number, the bytes are in the memo file. */
export const isMemo = (table: DbfTable, field: DbfField) =>
  'MGPW'.includes(field.type) || (field.type === 'B' && !(table.version >= 0x30 && table.version <= 0x32));

/** Fields whose contents are bytes rather than text; they are read as hexadecimal. */
export const isBinary = (table: DbfTable, field: DbfField) =>
  'GPWQ'.includes(field.type) || (field.binary && 'CMV'.includes(field.type)) || (field.type === 'B' && isMemo(table, field));

function readMemo(memo: DataView | undefined, block: number, limit: number): Uint8Array | null {
  if (!memo || !(block > 0) || memo.byteLength < 8) return null;
  const at = block * (memo.getUint16(6) || 1); // the memo file is big-endian, unlike the table
  if (at + 8 > memo.byteLength) return null;
  const length = Math.min(memo.getUint32(at + 4), memo.byteLength - at - 8, limit);
  return new Uint8Array(memo.buffer, memo.byteOffset + at + 8, length);
}

/** Returns a function that reads one row: whether it is flagged as deleted, and its values in field order. memoLimit caps the bytes read from each memo, for previews. */
export function rowReader(table: DbfTable, codePage: string, memo?: DataView, memoLimit = Infinity) {
  const { bytes, fields, headerLength, recordLength, nullFlags } = table;
  const decode = textDecoder(codePage);
  const at = (start: number, length: number) => new Uint8Array(bytes.buffer, bytes.byteOffset + start, length);
  const ascii = (start: number, length: number) => String.fromCharCode(...at(start, length)).replace(/\0/g, ' ').trim();

  return (row: number): { deleted: boolean; values: DbfValue[] } => {
    const start = headerLength + row * recordLength;
    const flagged = (bit?: number) =>
      bit !== undefined && nullFlags !== undefined && (bytes.getUint8(start + nullFlags.offset + (bit >> 3)) & (1 << (bit & 7))) !== 0;

    const values = fields.map((field): DbfValue => {
      if (flagged(field.nullBit)) return null;
      const from = start + field.offset;
      if (isMemo(table, field)) {
        const block = field.length === 4 ? bytes.getUint32(from, true) : Number(ascii(from, field.length));
        const body = readMemo(memo, block, memoLimit);
        return body && (isBinary(table, field) ? hex(body) : decode(body));
      }
      switch (field.type) {
        case 'C':
          return field.binary ? hex(at(from, field.length)) : decode(at(from, field.length)).replace(/[ \0]+$/, '');
        case 'V':
        case 'Q': {
          // When the bit is set the value is shorter than the field and its length sits in the last byte
          const length = flagged(field.varBit) ? Math.min(bytes.getUint8(from + field.length - 1), field.length) : field.length;
          return isBinary(table, field) ? hex(at(from, length)) : decode(at(from, length));
        }
        case 'D': {
          const text = ascii(from, 8);
          return /^\d{8}$/.test(text) && text !== '00000000' ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}` : null;
        }
        case 'T': {
          const day = bytes.getInt32(from, true);
          if (day <= 0) return null; // an empty DateTime, which FoxPro does not call null
          // Julian day 2440588 is 1970-01-01. FoxPro keeps whole seconds, stored with a millisecond of drift.
          const when = new Date((day - 2440588) * 86_400_000 + Math.round(bytes.getInt32(from + 4, true) / 1000) * 1000);
          return Number.isNaN(when.getTime()) ? null : when.toISOString().slice(0, 19).replace('T', ' ');
        }
        case 'L': {
          const flag = ascii(from, 1).toUpperCase();
          return flag === 'T' || flag === 'Y' ? true : flag === 'F' || flag === 'N' ? false : null;
        }
        case 'I':
        case '+':
          return String(bytes.getInt32(from, field.type === 'I'));
        case 'Y': {
          const units = bytes.getBigInt64(from, true);
          const digits = String(units < 0 ? -units : units).padStart(5, '0');
          return `${units < 0 ? '-' : ''}${digits.slice(0, -4)}.${digits.slice(-4)}`;
        }
        case 'B':
          return String(bytes.getFloat64(from, true));
        default:
          return ascii(from, field.length) || null; // N and F are text: kept digit for digit
      }
    });
    return { deleted: bytes.getUint8(start) === 0x2a, values };
  };
}

const cell = (value: DbfValue) => {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? '1' : '0';
  // An empty string is quoted, so a loader can tell it from a null
  return value === '' || /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
};
export const csvLine = (values: DbfValue[]) => values.map(cell).join(',') + '\r\n';

export type Dialect = 'sqlserver' | 'postgresql';

/** The column type a field loads into, for a staging table. */
export function sqlType(table: DbfTable, field: DbfField, dialect: Dialect): string {
  const ms = dialect === 'sqlserver';
  if (isBinary(table, field) || isMemo(table, field)) return ms ? 'nvarchar(max)' : 'text';
  switch (field.type) {
    case 'C':
    case 'V':
      return ms ? (field.length > 4000 ? 'nvarchar(max)' : `nvarchar(${Math.max(field.length, 1)})`) : `varchar(${Math.max(field.length, 1)})`;
    case 'N':
    case 'F':
      // FoxPro gives up decimal places to fit a larger number: N(5,2) can hold 99999, which decimal(5,2) cannot
      return `${ms ? 'decimal' : 'numeric'}(${Math.min(field.length + field.decimals, 38)}, ${Math.min(field.decimals, field.length)})`;
    case 'I':
    case '+':
      return ms ? 'int' : 'integer';
    case 'Y':
      return ms ? 'decimal(19, 4)' : 'numeric(19, 4)';
    case 'B':
      return ms ? 'float(53)' : 'double precision';
    case 'D':
      return 'date';
    case 'T':
      return ms ? 'datetime2(0)' : 'timestamp(0)';
    case 'L':
      return ms ? 'bit' : 'boolean';
    default:
      return ms ? 'nvarchar(max)' : 'text';
  }
}

export function createTable(table: DbfTable, name: string, dialect: Dialect): string {
  const quote = (id: string) => (dialect === 'sqlserver' ? `[${id.replace(/]/g, ']]')}]` : `"${id.replace(/"/g, '""')}"`);
  const lines = table.fields.map((field, i) => {
    const comma = i < table.fields.length - 1 ? ',' : '';
    return `    ${quote(field.name.toLowerCase())} ${sqlType(table, field, dialect)} NULL${comma}${isBinary(table, field) ? ' -- bytes, written as hexadecimal text' : ''}`;
  });
  return `CREATE TABLE ${quote(name.toLowerCase())} (\n${lines.join('\n')}\n);`;
}
