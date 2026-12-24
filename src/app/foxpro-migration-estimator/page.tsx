import Link from 'next/link';
import MigrationEstimator from '@/components/home/MigrationEstimator';
import ToolPage, { toolMetadata } from '@/components/home/ToolPage';
import { tools } from '@/lib/tools';

export const metadata = toolMetadata(tools.estimator);

export default function Page() {
  return (
    <ToolPage
      tool={tools.estimator}
      heading={<>What will leaving <em>FoxPro</em> take?</>}
      lead="A calculator for the first conversation about a Visual FoxPro migration. You bring the counts and the assumptions, it does the arithmetic and shows where the hours go. Nothing you type leaves the page unless you email it."
      app={<MigrationEstimator />}
    >
      <section className="hx-lab">
        <div>
          <p className="hx-cap">One real reference</p>
          <h2>The migration I ran</h2>
        </div>
        <div className="hx-prose">
          <p>
            I moved 42 financial workflows from Visual FoxPro to C#, .NET Core and SQL Server, as the sole engineer, part-time, over two and a half years, with no specification to work from. That is roughly one workflow every three weeks of calendar time, reports and data included.
          </p>
          <p>
            It is one project and not a benchmark. Use it as a sanity check: if your estimate says one part-time engineer will finish a workflow every two days, look again at the hours. The <Link href="/work/visual-foxpro-to-dotnet-migration">case study</Link> has the detail.
          </p>
        </div>
      </section>
      <section className="hx-lab">
        <div>
          <p className="hx-cap">Method</p>
          <h2>How to get numbers worth typing in</h2>
        </div>
        <div className="hx-prose">
          <ol>
            <li><strong>Count workflows with the people who do them.</strong> Ask what they finish in a day, a month and a year. The year-end job is the one that gets forgotten.</li>
            <li><strong>Count reports by who reads them.</strong> A report nobody opened this year is a deletion, not a migration.</li>
            <li><strong>Count tables from the data folder.</strong> The <Link href="/dbf-viewer">DBF viewer</Link> shows the rows, fields and deleted records in each one.</li>
            <li><strong>Price two workflows properly,</strong> an ordinary one and the worst one. Read the code, list the rules, and estimate each. Their average is a better hours figure than any rule of thumb.</li>
            <li><strong>Keep the allowances visible.</strong> Work hidden inside padded task estimates cannot be defended, and it is the first thing cut.</li>
          </ol>
          <p>
            The order of the work itself, from inventory to cutover, is in the <Link href="/articles/visual-foxpro-to-dotnet-migration-guide">Visual FoxPro to .NET migration guide</Link>. If you are weighing a converter against a rewrite, read <Link href="/articles/visual-foxpro-to-csharp-converter-tools">what FoxPro to C# converters can and cannot do</Link> first.
          </p>
        </div>
      </section>
    </ToolPage>
  );
}
