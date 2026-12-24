"use client";

import { useMemo, useRef, useState } from 'react';
import { CODE_PAGES, createTable, csvLine, isMemo, parseDbf, rowReader, sqlType, type DbfTable, type DbfValue, type Dialect } from '@/lib/dbf';

const PAGE = 25;
const SAMPLE = ['/samples/invoices.dbf', '/samples/invoices.fpt'];
// Forms, reports, menus and projects are tables too; each has its own pair of extensions
const TABLES = /\.(dbf|dbc|scx|vcx|frx|lbx|mnx|pjx)$/i;
const MEMOS = /\.(fpt|dct|sct|vct|frt|lbt|mnt|pjt)$/i;

interface Loaded { name: string; table: DbfTable; memo?: DataView }

const show = (value: DbfValue) => {
  if (value === null) return '';
  const text = String(value);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
};

function save(parts: BlobPart[], name: string, type: string) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens a FoxPro or dBase table from disk, previews it, and writes CSV and CREATE TABLE. Nothing is uploaded. */
export default function DbfViewer() {
  const picker = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [codePage, setCodePage] = useState('windows-1252');
  const [page, setPage] = useState(0);
  const [withDeleted, setWithDeleted] = useState(false);
  const [dialect, setDialect] = useState<Dialect>('sqlserver');
  const [status, setStatus] = useState('');
  const [over, setOver] = useState(false);

  const load = async (files: File[]) => {
    const main = files.find((f) => TABLES.test(f.name));
    const memoFile = files.find((f) => MEMOS.test(f.name));
    setStatus('');
    try {
      // A memo file on its own completes the table that is already open
      if (!main && memoFile && loaded) {
        setLoaded({ ...loaded, memo: new DataView(await memoFile.arrayBuffer()) });
        setError('');
        return;
      }
      if (!main) throw new Error('Choose a .dbf file, with its .fpt beside it if it has one.');
      const table = parseDbf(await main.arrayBuffer());
      setLoaded({ name: main.name, table, memo: memoFile && new DataView(await memoFile.arrayBuffer()) });
      setCodePage(table.codePage);
      setPage(0);
      setError('');
    } catch (e) {
      setLoaded(null);
      setError(e instanceof Error ? e.message : 'The file could not be read.');
    }
  };

  const sample = async () => {
    try {
      await load(await Promise.all(SAMPLE.map(async (path) => {
        const response = await fetch(path);
        if (!response.ok) throw new Error();
        return new File([await response.blob()], path.split('/').pop() ?? path);
      })));
    } catch {
      setError('The sample did not load. Check your connection and try again.');
    }
  };

  const table = loaded?.table;
  const rows = useMemo(() => {
    if (!loaded) return [];
    const { table, memo } = loaded;
    // The preview shows 120 characters, so it does not decode whole memos
    const read = rowReader(table, codePage, memo, 600);
    return Array.from({ length: Math.min(PAGE, table.rows - page * PAGE) }, (_, i) => ({ no: page * PAGE + i + 1, ...read(page * PAGE + i) }));
  }, [loaded, codePage, page]);
  const deleted = useMemo(() => {
    if (!table) return 0;
    let count = 0;
    for (let i = 0; i < table.rows; i++) if (table.bytes.getUint8(table.headerLength + i * table.recordLength) === 0x2a) count++;
    return count;
  }, [table]);

  const pages = table ? Math.max(1, Math.ceil(table.rows / PAGE)) : 1;
  const memoMissing = table !== undefined && !loaded?.memo && table.fields.some((f) => isMemo(table, f));
  const base = loaded?.name.replace(/\.[^.]+$/, '') ?? '';
  const sql = table ? createTable(table, base, dialect) : '';

  const exportCsv = async () => {
    if (!loaded) return;
    const { table, memo } = loaded;
    const read = rowReader(table, codePage, memo);
    // The mark at the start tells Excel the file is UTF-8
    const parts: BlobPart[] = ['\ufeff' + csvLine(table.fields.map((f) => f.name.toLowerCase()))];
    let written = 0;
    let chunk = '';
    try {
      for (let i = 0; i < table.rows; i++) {
        const row = read(i);
        if (!row.deleted || withDeleted) {
          chunk += csvLine(row.values);
          written++;
        }
        // Large memos fill a string long before 5,000 rows do, so size ends a chunk too
        if (chunk.length > 4_000_000 || (i + 1) % 5000 === 0) {
          parts.push(new Blob([chunk]));
          chunk = '';
          setStatus(`Writing row ${(i + 1).toLocaleString('en-US')}…`);
          await new Promise((resolve) => setTimeout(resolve)); // let the page breathe between chunks
        }
      }
      save([...parts, chunk], `${base}.csv`, 'text/csv;charset=utf-8');
      setStatus(`${written.toLocaleString('en-US')} rows written to ${base}.csv`);
    } catch {
      setStatus('The CSV could not be written. The table may be too large for this browser tab.');
    }
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setStatus('CREATE TABLE copied');
    } catch {
      setStatus('Copying was blocked. Select the statement and copy it by hand.');
    }
  };

  return (
    <div
      className={`hx-demo hx-card hx-dbf${over ? ' is-over' : ''}`}
      data-clarity-mask="True"
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); void load([...e.dataTransfer.files]); }}
    >
      <div className="hx-demo-bar">
        <button type="button" className="hx-pill is-solid" onClick={() => picker.current?.click()}>{loaded ? 'Open another table' : 'Choose a .dbf file'}</button>
        <button type="button" className="hx-pill" onClick={sample}>Try the sample</button>
        <span className="hx-cap">{loaded ? loaded.name : 'Or drop it here, with its .fpt'}</span>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept=".dbf,.fpt,.dbc,.dct,.scx,.sct,.vcx,.vct,.frx,.frt,.lbx,.lbt,.mnx,.mnt,.pjx,.pjt"
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void load(files); }}
        />
      </div>

      {error && <p className="hx-dbf-warn" role="alert">{error}</p>}
      {!loaded && !error && <p className="hx-demo-note">The file is read by this page, in your browser. It is not uploaded, stored or logged.</p>}

      {table && loaded && (
        <>
          <dl className="hx-demo-stats">
            <div><dt>{table.rows.toLocaleString('en-US')}</dt><dd>rows</dd></div>
            <div><dt data-state={deleted ? 'Review' : undefined}>{deleted.toLocaleString('en-US')}</dt><dd>flagged deleted</dd></div>
            <div><dt>{table.fields.length}</dt><dd>fields</dd></div>
          </dl>
          {table.rows < table.headerRows && <p className="hx-dbf-warn">The header says {table.headerRows.toLocaleString('en-US')} rows, but the file holds {table.rows.toLocaleString('en-US')}. It may be a truncated copy.</p>}
          {memoMissing && <p className="hx-dbf-warn">This table has memo fields and their file is not open, so they are empty below. Add the file with the same name ending in .fpt (or .sct, .vct, .frt for a form, class or report).</p>}
          <div className="hx-demo-bar">
            <label>
              <span className="hx-cap">Code page</span>
              <select value={codePage} onChange={(e) => setCodePage(e.target.value)}>
                {CODE_PAGES.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <span className="hx-demo-note">{table.codePageKnown ? 'Read from the header.' : 'The header has no code page mark this page recognises, so this is a guess.'} Change it if accented letters look wrong.</span>
          </div>

          <div className="hx-dbf-table" role="region" aria-label={`Rows of ${loaded.name}`} tabIndex={0} data-lenis-prevent>
            <table>
              <thead><tr><th scope="col">#</th>{table.fields.map((f) => <th scope="col" key={f.offset}>{f.name.toLowerCase()}</th>)}</tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.no} className={row.deleted ? 'is-deleted' : undefined}>
                    <th scope="row">{row.no}{row.deleted && <span className="sr-only"> (flagged deleted)</span>}</th>
                    {row.values.map((value, i) => <td key={table.fields[i].offset}>{value === null ? <span className="hx-dbf-null">empty</span> : show(value)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hx-demo-bar">
            <button type="button" className="hx-pill" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className="hx-pill" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
            <span className="hx-demo-note" aria-live="polite">Page {(page + 1).toLocaleString('en-US')} of {pages.toLocaleString('en-US')}</span>
          </div>

          <h3>Export</h3>
          <div className="hx-demo-bar">
            <button type="button" className="hx-pill is-solid" onClick={exportCsv}>Download CSV</button>
            <label><input type="checkbox" checked={withDeleted} onChange={(e) => setWithDeleted(e.target.checked)} /> Include rows flagged as deleted</label>
          </div>
          <p className="hx-demo-note">Values are exported unchanged, so a cell that starts with =, +, - or @ can run as a formula in a spreadsheet. If you do not trust the table, import the CSV as text.</p>
          <div className="hx-demo-bar" role="group" aria-label="Database for the CREATE TABLE statement">
            {([['sqlserver', 'SQL Server'], ['postgresql', 'PostgreSQL']] as const).map(([id, label]) => (
              <button key={id} type="button" className={`hx-pill${dialect === id ? ' is-solid' : ''}`} aria-pressed={dialect === id} onClick={() => setDialect(id)}>{label}</button>
            ))}
            <button type="button" className="hx-pill" onClick={copySql}>Copy CREATE TABLE</button>
          </div>
          <pre className="hx-demo-code" tabIndex={0} aria-label="CREATE TABLE statement"><code>{sql}</code></pre>
          <p className="hx-demo-note" role="status">{status}</p>

          <details className="hx-dbf-fields">
            <summary>Field list</summary>
            <div className="hx-dbf-table" role="region" aria-label="Field list" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Width</th><th scope="col">Decimals</th><th scope="col">Loads into</th></tr></thead>
                <tbody>
                  {table.fields.map((f) => <tr key={f.offset}><th scope="row">{f.name.toLowerCase()}</th><td>{f.type}</td><td>{f.length}</td><td>{f.decimals}</td><td>{sqlType(table, f, dialect)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
