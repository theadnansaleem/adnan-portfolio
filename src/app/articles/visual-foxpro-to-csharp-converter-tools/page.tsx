import type { Metadata } from 'next';
import Link from 'next/link';
import ArticlePage, { articleMetadata } from '@/components/home/ArticlePage';
import { article } from '@/lib/articles';

const meta = article('visual-foxpro-to-csharp-converter-tools');
export const metadata: Metadata = articleMetadata(meta);

// Illustrations of the pattern, not code from the project or output from any product
const FOXPRO = `PROCEDURE ApplyPayment
LPARAMETERS tcInvoice, tnPaid
SELECT invoices
SET ORDER TO invoice_no
SEEK tcInvoice
IF FOUND()
  REPLACE balance WITH balance - tnPaid
  IF balance <= 0
    REPLACE status WITH "PAID"
  ENDIF
ENDIF
ENDPROC`;

const LITERAL = `// "vfp" stands for whatever runtime helper the output depends on
public void ApplyPayment(string tcInvoice, decimal tnPaid)
{
    vfp.Select("invoices");
    vfp.SetOrder("invoice_no");
    vfp.Seek(tcInvoice);
    if (vfp.Found())
    {
        vfp.Replace("balance", vfp.Field<decimal>("balance") - tnPaid);
        if (vfp.Field<decimal>("balance") <= 0)
            vfp.Replace("status", "PAID");
    }
}`;

const IDIOMATIC = `public class Invoice
{
    public int Id { get; private set; }
    public string InvoiceNo { get; private set; } = "";
    public decimal Balance { get; private set; }
    public InvoiceStatus Status { get; private set; }
    [Timestamp] public byte[] Version { get; private set; } = [];

    public void ApplyPayment(decimal paid)
    {
        Balance -= paid;
        if (Balance <= 0) Status = InvoiceStatus.Paid;
    }
}

public async Task<bool> ApplyPaymentAsync(string invoiceNo, decimal paid)
{
    var invoice = await db.Invoices
        .SingleOrDefaultAsync(i => i.InvoiceNo == invoiceNo);
    if (invoice is null) return false;   // the old code did nothing, silently

    invoice.ApplyPayment(paid);
    await db.SaveChangesAsync();         // throws if someone else changed the row
    return true;
}`;

export default function Page() {
  return (
    <ArticlePage article={meta}>
      <p>
        There are tools that turn Visual FoxPro code into C#, and some are actively sold and updated. What they give you is a translation of the code, not a finished .NET application. Whether that is useful depends on how your FoxPro is written and how long the result has to live.
      </p>
      <p>
        I migrated 42 financial workflows from Visual FoxPro to C# and .NET Core as the sole engineer, working part-time over two and a half years, with no specification. The business logic was redesigned into a new domain layer, so read this as a guide to choosing, not a set of product reviews. The tool descriptions below come from each project&apos;s own pages, read in December 2026. Treat them as the makers&apos; claims, not test results.
      </p>

      <h2>FoxPro to C# converters and tools available now</h2>
      <p>These tools do different jobs, so look at the output column first.</p>
      <div className="hx-prose-table" role="region" aria-label="FoxPro to .NET conversion tools" tabIndex={0}>
        <table>
          <caption>FoxPro to .NET tools, what their own pages say, and what you get</caption>
          <thead><tr><th scope="col">Tool</th><th scope="col">What its site says</th><th scope="col">Output</th></tr></thead>
          <tbody>
            <tr>
              <td><a href="https://www.fmpromigrator.com/products/vfpcc/vfp_code_converter.html">VFP Code Converter</a> (.com Solutions)</td>
              <td>Sends PRG files to an AI model you choose and converts them to more than 50 languages. It converts only PRG code, not forms, reports, menus or database files.</td>
              <td>C# source files to integrate yourself</td>
            </tr>
            <tr>
              <td><a href="https://www.fmpromigrator.com/services/vfp_conversion.html">FmPro Migrator</a> (.com Solutions)</td>
              <td>Covers PRG and form code, forms, reports and DBF data. It can use cloud models or local ones for closed networks. The company claims &quot;nearly 100% accurate&quot; code conversion.</td>
              <td>Code plus generated screens. For C#, the page lists WPF with EF Core as available and ASP.NET as planned</td>
            </tr>
            <tr>
              <td><a href="https://info.innovatixinc.com/code-morph-vfp-conversion-tool">CodeMORPH</a> (Innovatix)</td>
              <td>Turns VFP code into multi-tier .NET applications, with inline warnings where code is a problem. The page does not say how forms and reports are handled.</td>
              <td>.NET source with flagged gaps</td>
            </tr>
            <tr>
              <td><a href="https://www.xsharp.eu/">X#</a></td>
              <td>An open source .NET language with a FoxPro dialect, a DBF driver and a project converter called VFPXPorter. Version 3.1 came out in December 2026.</td>
              <td>X# code on .NET, not C#</td>
            </tr>
            <tr>
              <td><a href="https://github.com/yellowfeather/DbfDataReader">DbfDataReader</a></td>
              <td>A .NET library that reads DBF tables, memo files and compound indexes, and can feed <code>SqlBulkCopy</code>. Last release November 2026.</td>
              <td>Data access only, no code conversion</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        None of the pages above offers a free box where you paste FoxPro and get C# back. If you are looking for a FoxPro to C# converter online, the practical option is a general AI assistant, one procedure at a time. Before you paste anything, check that you are allowed to send that code to an outside service, and remove connection strings and customer data.
      </p>
      <p>
        If you use an AI assistant on forms, it needs text. FoxPro keeps forms, classes and reports in binary table files. <a href="https://github.com/fdbozzo/foxbin2prg">FoxBin2Prg</a>, still updated in November 2026, converts them to readable text, which also lets you put them under version control.
      </p>

      <h2>How close X# is to running FoxPro code</h2>
      <p>
        X# answers a different question: how to keep FoxPro-style code and move it onto .NET. Its team is open about the gaps. In June 2026, with version 3.0 just released, they wrote that it was <a href="https://www.xsharp.eu/articles/visual-foxpro-support-in-x-3">not yet practical to port real-life applications</a>, and that they expected 3.1 to change that.
      </p>
      <p>
        Version 3.1 is now out, so check the <a href="https://www.xsharp.eu/itm-help/foxpro-compatibility-list">compatibility list</a> against your own code. The functions table, updated on 12 December 2026, showed 306 functions fully supported, 20 partially supported and 31 not available yet, with 76 that will not be supported. <code>TABLEUPDATE()</code> and <code>TABLEREVERT()</code> were among the 31, which matters if your forms use buffering.
      </p>
      <p>
        The rest of the page is dated 24 October 2026. It listed <code>SEEK</code>, <code>SCAN</code> and <code>REPLACE</code> as supported, and SQL <code>SELECT</code>, <code>REPORT FORM</code> and <code>BEGIN TRANSACTION</code> as not implemented. Watch for the entries marked &quot;accepted, no effect&quot;: those commands compile and then do nothing.
      </p>

      <h2>What a converter can and cannot carry over</h2>
      <p>
        Expressions, conditions, loops and string functions are the easy part. The trouble is behaviour that is not written in the line being converted.
      </p>
      <ul>
        <li><strong>Work areas.</strong> A command acts on whichever table is selected and wherever its record pointer sits. That may have been set in another procedure. A converter must either emulate the pointer with a runtime library or guess which row was meant.</li>
        <li><strong>SET settings.</strong> <code>SET EXACT</code>, <code>SET DELETED</code> and <code>SET NEAR</code> change what later lines do. <code>SET EXACT</code> is <a href="https://learn.microsoft.com/en-us/previous-versions/kf2c7kaz(v=vs.90)">scoped to the data session</a>, so one procedure can behave differently depending on the form that calls it.</li>
        <li><strong>SEEK and string comparison.</strong> With <code>SET EXACT OFF</code>, the default, a comparison stops at the end of the right-hand value, so <code>SEEK</code> can match on a prefix. C# <code>==</code> never does.</li>
        <li><strong>Macro substitution.</strong> <code>&amp;cFilter</code> puts the contents of a variable into the command at run time. If the text comes from a table or from user input, no tool can know from the source what it will be.</li>
        <li><strong>Form buffering.</strong> With <a href="https://learn.microsoft.com/en-us/previous-versions/eea7s72h(v=vs.90)">optimistic row buffering</a>, moving the record pointer is enough to write the change, so there may be no save command in the code to convert. The .NET version needs an explicit save and a <a href="https://learn.microsoft.com/en-us/ef/core/saving/concurrency">concurrency check</a>.</li>
        <li><strong>Reports.</strong> Layout can be converted. Calculations held in report expressions, variables and groups need checking against printed output, as I describe in <Link href="/articles/visual-foxpro-reports-to-blazor-dotnet">replacing FoxPro reports with Blazor</Link>.</li>
      </ul>
      <p>
        .com Solutions publishes a useful example of its own. On its <a href="https://www.fmpromigrator.com/services/vfp_conversion.html">conversion page</a>, <code>EMPTY()</code> on a text field first becomes <code>string.IsNullOrEmpty</code>, which is false for a field full of spaces. FoxPro pads character fields with spaces, so on untrimmed data the test would change meaning. Adding what the company calls a training record switches the output to <code>IsNullOrWhiteSpace</code>. Someone has to know to ask for that.
      </p>

      <h2>The same procedure, translated and rewritten</h2>
      <p>Here is a small FoxPro procedure that applies a payment to an invoice:</p>
      <pre><code>{FOXPRO}</code></pre>
      <p>A literal translation keeps every step. I wrote this one by hand to show the shape:</p>
      <pre><code>{LITERAL}</code></pre>
      <p>
        It is C#, but it is only correct if the helper reproduces work areas, index order and <code>SET EXACT</code>, and you cannot test it without a table open in the right state. The rewrite says what the procedure means:
      </p>
      <pre><code>{IDIOMATIC}</code></pre>
      <p>
        The rewrite also raises questions the translation hides. If invoice <code>INV-10</code> does not exist and <code>SET EXACT</code> is off, the old <code>SEEK</code> can land on <code>INV-100</code> and apply the payment there. Is that a bug to fix or something users have learned to avoid? What should happen when no invoice is found? What if the payment is larger than the balance? A person has to answer those, whichever tool you use.
      </p>

      <h2>Convert, keep running or rewrite</h2>
      <div className="hx-prose-table" role="region" aria-label="Choosing between converting, a compatible runtime and a rewrite" tabIndex={0}>
        <table>
          <caption>Which route fits which FoxPro system</caption>
          <thead><tr><th scope="col">Route</th><th scope="col">Right choice when</th><th scope="col">Wrong choice when</th><th scope="col">What you own afterwards</th></tr></thead>
          <tbody>
            <tr>
              <td>Convert the code</td>
              <td>Much of the logic is in PRG files with clear inputs and outputs, there is a lot of it, and you can test the results.</td>
              <td>The logic lives in form events, or nobody can say what correct output is.</td>
              <td>C# with a FoxPro structure, to be cleaned up over time</td>
            </tr>
            <tr>
              <td>Compatible runtime</td>
              <td>The team knows FoxPro, the application is stable, and the features you use are on the supported list.</td>
              <td>You need to hire C# developers, or you depend on unsupported commands.</td>
              <td>FoxPro-style code on .NET, tied to that runtime</td>
            </tr>
            <tr>
              <td>Rewrite by workflow</td>
              <td>The system will be changed for years, moves to the web, or needs SQL Server and proper tests.</td>
              <td>The system is due to be retired soon, or no one is available to confirm the rules.</td>
              <td>A normal .NET application</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        You can mix them. A converter is a good choice for a library of pure calculations, even inside a rewrite. It is also a fast way to get a first readable draft of code that nobody on the team can read. X# is worth a serious look when the alternative is doing nothing. For the third route, the order of work is in my <Link href="/articles/visual-foxpro-to-dotnet-migration-guide">step-by-step FoxPro to .NET migration guide</Link>, which also has a table of FoxPro functions and their C# equivalents.
      </p>
      <p>
        To compare the routes in time and money, the <Link href="/foxpro-migration-estimator">FoxPro migration estimator</Link> lets you set the hours per workflow, report and table yourself. Run it once with the hours a vendor promises and once with double.
      </p>

      <h2>Test a converter on your worst form in a day</h2>
      <p>
        A vendor chooses the code in its own demo. Pick the form everyone is afraid to touch, and ask for a trial or a proof conversion of that one.
      </p>
      <ol>
        <li><strong>Choose the form.</strong> It should have buffering, at least one macro, a grid, and a report started from a button.</li>
        <li><strong>Copy the data.</strong> Work on a copy with personal details removed. The <Link href="/dbf-viewer">in-browser DBF viewer</Link> shows the fields and rows of a table without uploading the file.</li>
        <li><strong>Record the truth first.</strong> Run ten real cases in the old form and save the rows before and after, including one cancelled edit and one search that finds nothing.</li>
        <li><strong>Convert, then build.</strong> Note how long it takes to compile, and count the edits you made by hand.</li>
        <li><strong>Look for silence.</strong> Search the output for every macro, <code>SET</code> command and <code>ON ERROR</code> in the original. A warning is fine. A line that has vanished is not.</li>
        <li><strong>Replay the ten cases.</strong> Compare rows, not screens. Then edit the same record in two sessions and see who wins.</li>
        <li><strong>Read one method aloud.</strong> Ask a C# developer who has never seen FoxPro to explain it. If they cannot, that is your maintenance cost.</li>
        <li><strong>Ask about dependencies.</strong> Find out whether the output needs a vendor runtime, which .NET version it targets, where your source code is sent, and when the last release was.</li>
      </ol>
      <p>
        Multiply the time spent on hand edits by the number of forms you have. It is a rough figure, and a cautious one if you picked the worst form, but it comes from your code. If the tool passes, use it.
      </p>

      <h2>Move the data separately</h2>
      <p>
        Converting code and moving data are different jobs, and the data half is easier to automate and check. Whichever route you take, load the DBF files with a script you can run again and check with control totals. The full method is in <Link href="/articles/visual-foxpro-to-sql-server-data-migration">Visual FoxPro to SQL Server: a repeatable data migration</Link>.
      </p>

    </ArticlePage>
  );
}
