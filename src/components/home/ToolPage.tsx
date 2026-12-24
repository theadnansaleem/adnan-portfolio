import type { Metadata } from 'next';
import Link from 'next/link';
import PageFrame from './PageFrame';
import QuickAnswers from './QuickAnswers';
import { profile } from '@/lib/data';
import { roles } from '@/lib/roles';
import { faqJsonLd, pageJsonLd, pageTitle } from '@/lib/seo';
import { toolJsonLd, type Tool } from '@/lib/tools';

export const toolMetadata = (tool: Tool): Metadata => ({
  title: pageTitle(tool.title),
  description: tool.description,
  alternates: { canonical: tool.path },
  openGraph: { title: tool.title, description: tool.description, url: tool.path },
});

/** A free tool: heading, the tool itself, the page's own sections, quick answers and the way to the service behind it. */
export default function ToolPage({ tool, heading, lead, app, children }: { tool: Tool; heading: React.ReactNode; lead: string; app: React.ReactNode; children: React.ReactNode }) {
  return (
    <PageFrame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: pageJsonLd(tool.path, tool.name, tool.description) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toolJsonLd(tool) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(tool.faq) }} />
      <header className="hx-head">
        <p className="hx-cap"><b>{tool.name}</b> Free, runs in your browser</p>
        <h1 className="hx-article-title">{heading}</h1>
        <p>{lead}</p>
      </header>
      {app}
      {children}
      <section className="hx-lab">
        <div>
          <p className="hx-cap">Quick answers</p>
          <h2>Before you ask</h2>
        </div>
        <QuickAnswers faq={tool.faq} />
      </section>
      <section className="hx-study-cta hx-card">
        <div>
          <p className="hx-cap">Need it done, not only measured?</p>
          <h2>I migrate FoxPro systems</h2>
          <p>42 financial workflows moved from Visual FoxPro to C#, .NET Core and SQL Server, as the sole engineer.</p>
        </div>
        <div className="hx-actions">
          <Link className="hx-pill is-solid is-big" href={roles.foxpro.path}>See the migration work ↘</Link>
          {profile.booking && <a className="hx-pill is-big" href={profile.booking} target="_blank" rel="noopener noreferrer">Book a call ↗</a>}
        </div>
      </section>
    </PageFrame>
  );
}
