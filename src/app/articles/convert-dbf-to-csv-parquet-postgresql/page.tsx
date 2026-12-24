import type { Metadata } from 'next';
import Link from 'next/link';
import ArticlePage, { articleMetadata } from '@/components/home/ArticlePage';
import { article } from '@/lib/articles';

const meta = article('convert-dbf-to-csv-parquet-postgresql');
export const metadata: Metadata = articleMetadata(meta);

// The script and its output are copied from a run against a small test table, not from the project
const INSTALL = `python3 -m venv venv
venv/bin/pip install dbfread pyarrow

venv/bin/python dbf_export.py data/invoices.dbf out
venv/bin/python dbf_export.py data/invoices.dbf out --encoding cp1252   # override the code page mark
venv/bin/python dbf_export.py data/staff.dbf out --skip photo           # leave a column out`;

const SCRIPT = `"""Convert one .dbf (with its .fpt) to typed Parquet and to CSV for COPY."""
import argparse
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.csv as pacsv
import pyarrow.parquet as pq
from dbfread import DBF, FieldParser

BATCH = 50_000
NULLABLE, BINARY = 0x02, 0x04  # bits in the field descriptor's flag byte


class ExactParser(FieldParser):
    """Keep decimals exact, and DateTime on the whole second FoxPro meant."""

    def parseN(self, field, data):
        text = data.strip(b" \\0").decode("ascii")
        if "*" in text:
            raise ValueError(f"{field.name}: overflowed number {text!r}")
        return Decimal(text) if text else None

    parseF = parseN

    def parseT(self, field, data):
        value = super().parseT(field, data)
        return value and (value + timedelta(milliseconds=500)).replace(microsecond=0)


def arrow_type(field):
    if field.type in "NF":
        return pa.decimal128(field.length, field.decimal_count)
    if field.type in "CM" and field.reserved1 & BINARY:
        return None  # NOCPTRANS: bytes, not text
    return {
        "C": pa.string(), "M": pa.string(), "I": pa.int32(),
        "Y": pa.decimal128(19, 4), "B": pa.float64(), "D": pa.date32(),
        "T": pa.timestamp("us"), "L": pa.bool_(),
    }.get(field.type)


def rows(table, wanted):
    # One bit per nullable field, in field order. Varchar would add bits of
    # its own, which is one reason main() refuses it.
    nullable = [f.name for f in table.fields if f.reserved1 & NULLABLE]
    for rec in table:
        bits = int.from_bytes(rec.get("_nullflags", b""), "little")
        for i, name in enumerate(nullable):
            if bits >> i & 1:
                rec[name] = None
        yield {name: rec[name] for name in wanted}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dbf", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--encoding", help="override the code page mark, e.g. cp1252")
    ap.add_argument("--skip", nargs="*", default=[], help="columns to leave out")
    args = ap.parse_args()

    table = DBF(args.dbf, encoding=args.encoding, lowernames=True,
                parserclass=ExactParser)
    head = table.header
    if args.dbf.stat().st_size < head.headerlen + head.numrecords * head.recordlen:
        raise SystemExit("The file is shorter than its header says")
    fields = [f for f in table.fields
              if f.type != "0" and f.name not in args.skip]
    varlen = [f.name for f in table.fields if f.type == "V"]
    refused = [f"{f.name} ({f.type})" for f in fields if arrow_type(f) is None]
    if varlen or refused:
        raise SystemExit(f"Not handled: varchar {varlen}, other {refused}")

    schema = pa.schema([(f.name, arrow_type(f)) for f in fields])
    numeric = [f.name for f in fields if f.type in "NFYI"]
    sums = dict.fromkeys(numeric, Decimal(0))
    live = 0
    args.out.mkdir(parents=True, exist_ok=True)
    parquet = args.out / f"{table.name}.parquet"

    def flush(batch):
        chunk = pa.Table.from_pylist(batch, schema=schema)
        pq_out.write_table(chunk)
        csv_out.write_table(chunk)

    with pq.ParquetWriter(parquet, schema) as pq_out, \\
         pacsv.CSVWriter(args.out / f"{table.name}.csv", schema) as csv_out:
        batch = []
        for row in rows(table, schema.names):
            live += 1
            for name in numeric:
                sums[name] += row[name] or 0
            batch.append(row)
            if len(batch) == BATCH:
                flush(batch)
                batch = []
        flush(batch)

    deleted = len(table.deleted)
    print(f"{table.name}: code page {table.encoding}, header says "
          f"{table.header.numrecords}, live {live}, deleted {deleted}")
    if live + deleted != table.header.numrecords:
        raise SystemExit("Row count does not match the header")

    back = pq.ParquetFile(parquet)
    if back.metadata.num_rows != live:
        raise SystemExit("Parquet row count differs")
    nulls = dict.fromkeys(schema.names, 0)
    totals = dict.fromkeys(numeric, 0)
    for chunk in back.iter_batches(BATCH):
        for name in schema.names:
            nulls[name] += chunk[name].null_count
        for name in numeric:
            totals[name] += pc.sum(chunk[name]).as_py() or 0
    for name, kind in zip(schema.names, schema.types):
        line = f"  {name:<12}{str(kind):<20}nulls {nulls[name]}"
        if name in sums:
            if totals[name] != sums[name]:
                raise SystemExit(f"{name}: {totals[name]} in Parquet, {sums[name]} in DBF")
            line += f"  sum {totals[name]}"
        print(line)


if __name__ == "__main__":
    main()`;

const OUTPUT = `invoices: code page cp1252, header says 4, live 3, deleted 1
  inv_no      string              nulls 0
  customer    string              nulls 0
  amount      decimal128(12, 2)   nulls 0  sum 1250.20
  qty         int32               nulls 0  sum -1
  credit      decimal128(19, 4)   nulls 0  sum 922337203685462.2041
  inv_date    date32[day]         nulls 1
  posted      timestamp[us]       nulls 1
  paid        bool                nulls 0
  notes       string              nulls 0
  agent_id    int32               nulls 1  sum 7`;

const PG_LOAD = `CREATE TABLE invoices (
    inv_no    varchar(8),
    customer  varchar(30),
    amount    numeric(12,2),
    qty       integer,
    credit    numeric(19,4),
    inv_date  date,
    posted    timestamp(0),
    paid      boolean,
    notes     text,
    agent_id  integer
);

-- psql reads the file on your machine; keep the command on one line
\\copy invoices FROM 'out/invoices.csv' WITH (FORMAT csv, HEADER MATCH, ENCODING 'UTF8')`;

const PG_CHECK = `SELECT count(*)                    AS live_rows,
       count(*) - count(inv_date)  AS empty_dates,
       sum(amount)                 AS amount,
       sum(qty)                    AS qty,
       sum(credit)                 AS credit
FROM invoices;`;

const AZURE = `-- Needs a database master key only if the credential holds a secret, such as a SAS token
CREATE DATABASE SCOPED CREDENTIAL ExportCredential WITH IDENTITY = 'Managed Identity';

CREATE EXTERNAL DATA SOURCE ExportFiles
WITH (
    TYPE = BLOB_STORAGE,
    LOCATION = 'https://<account>.blob.core.windows.net/export',
    CREDENTIAL = ExportCredential
);

BULK INSERT staging.invoices
FROM 'invoices.csv'              -- relative to the data source, never C:\\...
WITH (
    DATA_SOURCE = 'ExportFiles',
    FORMAT = 'CSV',
    FIRSTROW = 2,
    CODEPAGE = '65001',          -- the script writes UTF-8
    ROWTERMINATOR = '0x0a',      -- and ends lines with a line feed
    KEEPNULLS,
    TABLOCK
);`;

const MYSQL = `LOAD DATA LOCAL INFILE 'out/invoices.csv'
INTO TABLE invoices
CHARACTER SET utf8mb4
FIELDS TERMINATED BY ',' ENCLOSED BY '"' ESCAPED BY ''
LINES TERMINATED BY '\\n'
IGNORE 1 LINES
(inv_no, customer, @amount, @qty, @credit, @inv_date, @posted, @paid, notes, @agent_id)
SET amount   = NULLIF(@amount, ''),
    qty      = NULLIF(@qty, ''),
    credit   = NULLIF(@credit, ''),
    inv_date = NULLIF(@inv_date, ''),
    posted   = NULLIF(@posted, ''),
    paid     = NULLIF(@paid, '') = 'true',
    agent_id = NULLIF(@agent_id, '');

SHOW WARNINGS;`;

const REDSHIFT = `COPY invoices
FROM 's3://<bucket>/export/invoices.parquet'
IAM_ROLE 'arn:aws:iam::<account-id>:role/<role>'
FORMAT AS PARQUET;`;

export default function Page() {
  return (
    <ArticlePage article={meta}>
      <p>
        You have a folder of <code>.dbf</code> files, no copy of Visual FoxPro, and a target that is not a SQL Server on the same network. This article covers that case: reading the tables with Python, writing typed Parquet and a clean CSV, and loading them into PostgreSQL, Azure SQL Database, MySQL or Amazon Redshift.
      </p>
      <p>
        My own FoxPro work was a migration of 42 financial workflows to C# and .NET Core on SQL Server, as the sole engineer. If that is your route, read <Link href="/articles/visual-foxpro-to-sql-server-data-migration">Visual FoxPro to SQL Server: a repeatable data migration</Link> instead. It covers staging, constraints, index expressions and collations, which I do not repeat here.
      </p>

      <h2>Look at the file before converting it</h2>
      <p>
        Copy the whole folder while the old application is closed, and keep each <code>.dbf</code> together with its <code>.fpt</code>. The memo text lives in the second file, and the first is incomplete without it.
      </p>
      <p>
        For one small table you may not need a script at all. My <Link href="/dbf-viewer">DBF viewer</Link> opens a <code>.dbf</code> with its optional <code>.fpt</code> in the browser, shows the fields, previews the rows and exports CSV, and the files never leave your machine. It is also a quick way to check whether names with accents look right before you convert anything in bulk.
      </p>

      <h2>dbfread: what it does and where it needs help</h2>
      <p>
        <code>dbfread</code> is a pure Python reader for DBF files. It does not need FoxPro, an ODBC driver or Windows. It streams rows from disk, finds the memo file by itself, raises an error if that file is missing, and keeps deleted rows apart from live ones.
      </p>
      <p>
        It is also old. The latest release on PyPI is 2.0.7, from November 2016. The repository is not archived, but its last push was in July 2024. I would still use it for a one-off conversion, because the file format is not changing either. I would pin the version, and I would not trust its defaults with money. Four of them matter:
      </p>
      <ul>
        <li><strong>Numeric fields with decimals come back as floats.</strong> Currency is returned as <code>Decimal</code>, but Numeric and Float are not. The script replaces that parser.</li>
        <li><strong>Null flags are not applied.</strong> FoxPro stores nulls as bits in a hidden <code>_NullFlags</code> column. The library hands you those raw bytes and leaves the field alone, so in the test table below a null integer read as 0. The script applies the bits.</li>
        <li><strong>The code page is a guess from one header byte.</strong> If the byte is missing or unknown, the library falls back to ASCII and stops at the first accented character. That is the good outcome, because you find out.</li>
        <li><strong>Varchar needs care.</strong> A short Varchar value keeps its length in the last byte of the field, with a bit in the hidden column to say so. The library reads Varchar as if it were Character. The script refuses those tables rather than writing a stray byte into your text.</li>
      </ul>

      <h2>The script: DBF to Parquet and CSV</h2>
      <p>One file, two dependencies, one table per run:</p>
      <pre><code>{INSTALL}</code></pre>
      <p>Save this as <code>dbf_export.py</code>:</p>
      <pre><code>{SCRIPT}</code></pre>
      <p>
        The code and the output below are from a real run on Python 3.9 with dbfread 2.0.7 and pyarrow 21.0.0. The input was a four-row Visual FoxPro table built for the purpose: Character, Numeric, Integer, Currency, Date, DateTime, Logical and Memo fields, one empty date, one null, one row flagged as deleted, accented names, and a memo with quotes and a line break in it.
      </p>
      <pre><code>{OUTPUT}</code></pre>

      <h2>What the script decides for you</h2>
      <ul>
        <li><strong>Decimals stay exact.</strong> A Numeric(12,2) field becomes <code>decimal128(12, 2)</code> and Currency becomes <code>decimal128(19, 4)</code>. Neither passes through a float.</li>
        <li><strong>A number that does not fit stops the run.</strong> A field of width 12 can physically hold a number with more whole digits than <code>decimal(12,2)</code> allows. In that case pyarrow raises an error, and you widen the type in <code>arrow_type</code>. A field full of asterisks stops the run too; by default dbfread would strip them and return nothing.</li>
        <li><strong>Empty dates become null.</strong> So do numeric fields that contain only spaces. Whether an empty date means &quot;unknown&quot; or &quot;not yet&quot; is a question for the business, not for the converter.</li>
        <li><strong>Deleted rows are counted, not exported.</strong> Live plus deleted must equal the record count in the header, otherwise the script stops. A truncated file fails before that, because the script compares its size with what the header promises.</li>
        <li><strong>DateTime is rounded to the second.</strong> FoxPro can store 10:11:12 a millisecond short, and without rounding it would be exported as 10:11:11.999.</li>
        <li><strong>Text becomes UTF-8.</strong> The code page is printed on the first line. Read it. A wrong mark does not raise an error: the test table marked as code page 437 turned Café Müller into CafΘ Mⁿller without complaint. If the names look like that, rerun with <code>--encoding</code>.</li>
        <li><strong>Unsupported columns are named.</strong> General, Picture and binary text fields have to be left out with <code>--skip</code>, so dropping one is your decision and not a silent loss.</li>
      </ul>
      <p>
        Rows are written in batches of 50,000, so memory use depends on the batch and not on the size of the table. To convert a folder, call the script in a shell loop and keep the output as a log.
      </p>

      <h2>Type mapping for PostgreSQL, MySQL and Redshift</h2>
      <div className="hx-prose-table" role="region" aria-label="Visual FoxPro types mapped to Parquet, PostgreSQL, MySQL and Redshift" tabIndex={0}>
        <table>
          <caption>Visual FoxPro field types and the types to load them into</caption>
          <thead><tr><th scope="col">FoxPro field</th><th scope="col">Parquet (Arrow)</th><th scope="col">PostgreSQL</th><th scope="col">MySQL</th><th scope="col">Redshift</th></tr></thead>
          <tbody>
            <tr><td>C, Character(n)</td><td><code>string</code></td><td><code>varchar(n)</code> or <code>text</code></td><td><code>varchar(n)</code></td><td><code>varchar</code>, sized in bytes</td></tr>
            <tr><td>N or F, Numeric(w,d)</td><td><code>decimal128(w,d)</code></td><td><code>numeric(w,d)</code></td><td><code>decimal(w,d)</code></td><td><code>decimal(w,d)</code></td></tr>
            <tr><td>I, Integer</td><td><code>int32</code></td><td><code>integer</code></td><td><code>int</code></td><td><code>integer</code></td></tr>
            <tr><td>Y, Currency</td><td><code>decimal128(19,4)</code></td><td><code>numeric(19,4)</code></td><td><code>decimal(19,4)</code></td><td><code>decimal(19,4)</code></td></tr>
            <tr><td>B, Double</td><td><code>double</code></td><td><code>double precision</code></td><td><code>double</code></td><td><code>double precision</code></td></tr>
            <tr><td>D, Date</td><td><code>date32</code></td><td><code>date</code></td><td><code>date</code></td><td><code>date</code></td></tr>
            <tr><td>T, DateTime</td><td><code>timestamp[us]</code></td><td><code>timestamp(0)</code></td><td><code>datetime</code></td><td><code>timestamp</code></td></tr>
            <tr><td>L, Logical</td><td><code>bool</code></td><td><code>boolean</code></td><td><code>tinyint(1)</code></td><td><code>boolean</code></td></tr>
            <tr><td>M, Memo</td><td><code>string</code></td><td><code>text</code></td><td><code>longtext</code></td><td><code>varchar(max)</code></td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Do not use PostgreSQL&apos;s <code>money</code> type for Currency. Its number of decimal places comes from the <code>lc_monetary</code> setting, normally two, and FoxPro Currency has four.
      </p>
      <p>
        The SQL in the next sections follows each vendor&apos;s documentation. Unlike the Python script, it was not run for this article, so rehearse it on a copy.
      </p>

      <h2>FoxPro to PostgreSQL with COPY</h2>
      <p>Create the table, then load the CSV from <code>psql</code>:</p>
      <pre><code>{PG_LOAD}</code></pre>
      <p>
        <code>\copy</code> reads the file on the client with your own permissions. Plain <code>COPY ... FROM</code> with a file name reads it on the server and needs a superuser or the <code>pg_read_server_files</code> role. On a managed service you will almost always want <code>\copy</code>. <code>HEADER MATCH</code>, available since PostgreSQL 15, rejects the file if its column names differ from the table, which catches a reordered column before it loads.
      </p>
      <p>
        The quoting in the CSV matters. PostgreSQL reads an unquoted empty value as null and a quoted one as an empty string, and pyarrow writes exactly that: nothing for a null, <code>&quot;&quot;</code> for blank text. Python&apos;s own <code>csv</code> module writes both the same way by default, and the difference is lost.
      </p>
      <p>
        One failure to expect: PostgreSQL text columns cannot store a zero byte. If a memo contains one, the load fails. Clean those rows in the export, and log which ones you touched.
      </p>

      <h2>Visual FoxPro to Azure SQL Database</h2>
      <p>
        The <code>BULK INSERT</code> examples written for SQL Server on your own machine fail here, because Azure SQL Database cannot read a local path or a network share. The file has to be in Azure Storage first, reached through an external data source:
      </p>
      <pre><code>{AZURE}</code></pre>
      <p>
        Microsoft&apos;s page tells you to grant the server&apos;s managed identity the Storage Blob Data Contributor role on the container. In staging, use <code>nvarchar</code> for text and <code>datetime2</code> for DateTime, because the CSV has six fractional digits and <code>datetime</code> accepts at most three. Load Logical columns as <code>varchar(5)</code> and convert them in the transform; the strings TRUE and FALSE convert to <code>bit</code>.
      </p>
      <p>
        <code>BULK INSERT</code> does not accept Parquet in Azure SQL Database. <code>OPENROWSET</code> does, with <code>FORMAT = &apos;PARQUET&apos;</code> and an <code>abs://</code> location, but Microsoft&apos;s page for the feature still marked it as a preview in December 2026. For a cutover I would use the CSV.
      </p>

      <h2>FoxPro to MySQL</h2>
      <p>
        <code>LOAD DATA</code> treats an empty field differently from PostgreSQL. It becomes an empty string, a zero, or a zero date depending on the column, not null. Read every number, date and logical column that can be null into a variable and convert it. Text columns are loaded directly here, so a null memo arrives as an empty string:
      </p>
      <pre><code>{MYSQL}</code></pre>
      <p>
        <code>ESCAPED BY &apos;&apos;</code> is there because the default escape character is a backslash, which would eat the ones in Windows paths. <code>LOCAL</code> must be enabled on both the client and the server. It also turns many data errors into warnings and carries on, so compare the totals every time. <code>SHOW WARNINGS</code> lists only the first <code>max_error_count</code> of them.
      </p>

      <h2>Visual FoxPro to Redshift with Parquet</h2>
      <p>Redshift reads the Parquet file directly. Upload it to S3 and copy it in:</p>
      <pre><code>{REDSHIFT}</code></pre>
      <ul>
        <li>Columns are matched by position, not by name, and the counts must be equal. Create the table in the same order as the file.</li>
        <li>The bucket has to be in the same AWS Region as the cluster, and the <code>REGION</code> parameter is not supported for Parquet.</li>
        <li><code>MAXERROR</code> is not supported either. One bad value fails the whole command.</li>
        <li><code>VARCHAR</code> lengths are bytes, not characters. An accented letter takes two bytes in UTF-8 and the euro sign takes three, so a Character(30) field can overflow <code>varchar(30)</code>. Three times the FoxPro width is a safe size for Western text.</li>
        <li>A plain <code>TEXT</code> column becomes <code>varchar(256)</code>. Declare memos as <code>varchar(max)</code>, which holds 65,535 bytes, and check your longest memo first.</li>
      </ul>

      <h2>Control totals: prove that nothing changed</h2>
      <p>
        The script already compares the DBF with the Parquet file: row count, and the sum of every Numeric, Integer and Currency column. The last step is the same comparison in the database. For the test table:
      </p>
      <pre><code>{PG_CHECK}</code></pre>
      <p>
        The figures to match are the ones in the script&apos;s output: 3 live rows, 1 empty date, 1250.20, -1 and 922337203685462.2041. They should agree to the last digit. If they are close but not equal, look first for a float in the path. If the row count is short, read the load warnings first.
      </p>
      <p>
        Totals do not check text. Pick a few rows with accents, a few long memos, and the oldest and newest dates, and compare them by eye with the original.
      </p>

      <h2>After the tables are loaded</h2>
      <p>
        Converting the files is the small part of leaving FoxPro. The rules are in the forms, programs and reports, and none of them are in the <code>.dbf</code>. The order I would tackle them in is in the <Link href="/articles/visual-foxpro-to-dotnet-migration-guide">Visual FoxPro to .NET migration guide</Link>. If you need a first idea of time and cost, the <Link href="/foxpro-migration-estimator">FoxPro migration estimator</Link> lets you set every assumption yourself.
      </p>

    </ArticlePage>
  );
}
