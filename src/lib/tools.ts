import { profile } from './data';

export interface Tool {
  path: string;
  /** Short name, used in breadcrumbs, menus and links */
  name: string;
  title: string;
  description: string;
  /** Quick answers shown on the page and published as FAQ structured data: [question, answer] */
  faq: string[][];
}

// Free tools that run in the browser. Each has its own page under src/app.
export const tools = {
  dbf: {
    path: '/dbf-viewer',
    name: 'DBF viewer',
    title: 'DBF Viewer: open FoxPro tables online, export CSV',
    description: 'Open a Visual FoxPro or dBase .dbf file in your browser, memo fields included. Preview rows, export CSV and get a CREATE TABLE. Nothing is uploaded.',
    faq: [
      ['How do I open a DBF file without FoxPro?', 'Choose the .dbf file on this page, together with the .fpt file of the same name if there is one. The page reads the table in your browser and shows its rows, fields and deleted records. Visual FoxPro does not need to be installed.'],
      ['Is my data uploaded anywhere?', 'No. The file is read by JavaScript on your own computer. Nothing is sent to a server, and closing the tab discards it.'],
      ['How do I convert a DBF file to CSV?', 'Open the table and press Download CSV. The file is UTF-8 with a header row, dates are written as year-month-day, and rows flagged as deleted are left out unless you ask for them.'],
      ['Why are the memo fields empty?', 'Memo text is not in the .dbf. It is in a second file with the same name ending in .fpt. Open both together, or add the .fpt afterwards. dBase memo files ending in .dbt are not supported.'],
      ['Why do accented letters look wrong?', 'The table is being read in the wrong code page. The page uses the code page marked in the header; older DOS tables are often marked wrongly or not at all. Try cp437 or cp850 in the code page list.'],
      ['Can it open FoxPro forms and reports?', 'Yes. A .scx form, .vcx class library or .frx report is a table with a different extension. Open it with its .sct, .vct or .frt file and each control, with its properties and code, is a row.'],
    ],
  },
  estimator: {
    path: '/foxpro-migration-estimator',
    name: 'Migration estimator',
    title: 'FoxPro Migration Cost and Time Estimator',
    description: 'Estimate the time and cost of a Visual FoxPro migration from your own counts: workflows, reports, tables, team and rate. Every assumption is yours to change.',
    faq: [
      ['How long does a FoxPro migration take?', 'It depends on the number of workflows, how much of the logic is written down, and who does the work. Mine covered 42 workflows in two and a half years as a part-time engagement, with one engineer and no specification. That is roughly one workflow every three weeks.'],
      ['How much does a FoxPro migration cost?', 'Hours multiplied by a rate, so the hours are what need care. Count the workflows, reports and tables, price two or three real ones, then add allowances for finding the rules, for the parallel run and for contingency. The calculator does that arithmetic with your figures.'],
      ['What should I count: forms, tables or lines of code?', 'Workflows. A form may hold three jobs and a job may cross five forms, while lines of code include years of copies that nobody runs. A workflow is something a user can confirm still works.'],
      ['What makes a FoxPro migration run over?', 'Rules that exist only in the code, reports nobody mentioned until the last month, data that breaks the new constraints, and a cutover that was never rehearsed. The allowances in the calculator exist for those four.'],
      ['Is it cheaper to convert the code automatically?', 'It can be for a small system with a short life left. A converter carries the old structure across, so for software that will be maintained for years, compare the cost of living with the converted code and not only the cost of producing it.'],
    ],
  },
} satisfies Record<string, Tool>;

/** WebApplication structured data for a tool page, ready for a JSON-LD script tag. */
export const toolJsonLd = (tool: Tool) =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': `${profile.url}${tool.path}#app`,
    name: tool.name,
    description: tool.description,
    url: profile.url + tool.path,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    author: { '@id': `${profile.url}/#person` },
  }).replace(/</g, '\\u003c');
