import Link from 'next/link';
import DbfViewer from '@/components/home/DbfViewer';
import ToolPage, { toolMetadata } from '@/components/home/ToolPage';
import { tools } from '@/lib/tools';

export const metadata = toolMetadata(tools.dbf);

const TYPES = [
  ['C, V', 'Character, Varchar', 'Decoded from the table’s code page; trailing spaces removed from Character, kept in Varchar'],
  ['N, F', 'Numeric, Float', 'Kept digit for digit as text, never rounded'],
  ['Y', 'Currency', 'Exact, four decimal places'],
  ['I, B', 'Integer, Double', 'Number'],
  ['D, T', 'Date, DateTime', 'Year-month-day; an empty date becomes an empty cell'],
  ['L', 'Logical', '1 or 0 in the CSV'],
  ['M', 'Memo', 'Text from the .fpt file'],
  ['G, W, Q', 'General, Blob, Varbinary', 'Bytes, written as hexadecimal'],
];

export default function Page() {
  return (
    <ToolPage
      tool={tools.dbf}
      heading={<>Open a DBF file <em>without FoxPro</em></>}
      lead="Drop in a Visual FoxPro, FoxPro 2 or dBase III table and see what is inside: rows, memo text, field types and the records that were deleted but never packed. Then take it away as CSV with a CREATE TABLE to load it into."
      app={<DbfViewer />}
    >
      <section className="hx-lab">
        <div>
          <p className="hx-cap">Field types</p>
          <h2>What each field becomes</h2>
          <p>The CSV and the CREATE TABLE agree with each other, so one loads into the other.</p>
        </div>
        <div className="hx-prose">
          <div className="hx-prose-table" role="region" aria-label="Field types" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Code</th><th scope="col">FoxPro type</th><th scope="col">In the export</th></tr></thead>
              <tbody>{TYPES.map(([code, name, result]) => <tr key={code}><td><code>{code}</code></td><td>{name}</td><td>{result}</td></tr>)}</tbody>
            </table>
          </div>
          <p>
            Every column in the CREATE TABLE allows nulls, because it is meant for a staging table: load the rows as they are, then move them into the schema you want. The method is in <Link href="/articles/visual-foxpro-to-sql-server-data-migration">Visual FoxPro to SQL Server: a repeatable data migration</Link>. For many tables at once, or for Parquet, use the script in <Link href="/articles/convert-dbf-to-csv-parquet-postgresql">converting DBF files with Python</Link>.
          </p>
        </div>
      </section>
      <section className="hx-lab">
        <div>
          <p className="hx-cap">Limits</p>
          <h2>What it does not do</h2>
        </div>
        <div className="hx-prose">
          <ul>
            <li><strong>It does not change your file.</strong> It cannot edit, pack or recall records.</li>
            <li><strong>It does not read indexes.</strong> The expressions in a .cdx file often hold business rules, so list them in FoxPro before you retire it.</li>
            <li><strong>It loads the whole file into memory.</strong> A table near the two gigabyte FoxPro limit may be more than a browser tab can hold.</li>
            <li><strong>It does not open dBase .dbt memo files or encrypted tables.</strong></li>
            <li><strong>It does not defuse formulas.</strong> Text that starts with =, +, - or @ is exported as it is, so import a table you do not trust as text instead of opening the CSV in a spreadsheet.</li>
          </ul>
          <p>Planning the move and not only looking at the data? Put your table count into the <Link href="/foxpro-migration-estimator">migration estimator</Link>.</p>
        </div>
      </section>
    </ToolPage>
  );
}
