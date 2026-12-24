/** Every number is the reader's own assumption; nothing here is an industry figure. */
export interface Scope {
  workflows: number;
  hoursPerWorkflow: number;
  reports: number;
  hoursPerReport: number;
  tables: number;
  hoursPerTable: number;
  /** Extra analysis on the workflows when the old code is the only specification, in percent */
  discovery: number;
  /** Testing against the old system, rehearsals and cutover, in percent of the build */
  parallelRun: number;
  /** How far the high end sits above the low end, in percent */
  contingency: number;
  engineers: number;
  hoursPerWeek: number;
  /** Per hour, in whatever currency; 0 leaves cost out */
  rate: number;
}

export const DEFAULT_SCOPE: Scope = {
  workflows: 20, hoursPerWorkflow: 30, reports: 15, hoursPerReport: 10, tables: 60, hoursPerTable: 3,
  discovery: 25, parallelRun: 30, contingency: 40, engineers: 1, hoursPerWeek: 35, rate: 0,
};

export interface Estimate {
  parts: { label: string; hours: number }[];
  /** [low, high] */
  hours: [number, number];
  /** Null until there is someone to do the work */
  weeks: [number, number] | null;
  cost: [number, number] | null;
}

export function estimate(s: Scope): Estimate {
  const workflows = s.workflows * s.hoursPerWorkflow;
  const parts = [
    { label: 'Workflows', hours: workflows },
    { label: 'Finding the rules in the old code', hours: (workflows * s.discovery) / 100 },
    { label: 'Reports', hours: s.reports * s.hoursPerReport },
    { label: 'Tables and data load', hours: s.tables * s.hoursPerTable },
  ];
  const build = parts.reduce((sum, part) => sum + part.hours, 0);
  parts.push({ label: 'Parallel run and cutover', hours: (build * s.parallelRun) / 100 });
  const low = parts.reduce((sum, part) => sum + part.hours, 0);
  const range = (of: (hours: number) => number): [number, number] => [of(low), of((low * (100 + s.contingency)) / 100)];
  // ponytail: people are assumed to divide the work evenly; add a coordination cost if teams above three use this
  const capacity = s.engineers * s.hoursPerWeek;
  return {
    parts,
    hours: range((h) => Math.round(h)),
    weeks: capacity > 0 ? range((h) => Math.ceil(+(h / capacity).toFixed(6))) : null,
    cost: s.rate > 0 ? range((h) => Math.round(h * s.rate)) : null,
  };
}
