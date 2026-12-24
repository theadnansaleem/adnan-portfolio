"use client";

import { useState } from 'react';
import { trackPortfolioAction } from '@/lib/analytics';
import { profile } from '@/lib/data';
import { DEFAULT_SCOPE, estimate, type Scope } from '@/lib/estimate';

interface Input { key: keyof Scope; label: string; hint?: string; max: number }

const GROUPS: { title: string; inputs: Input[] }[] = [
  {
    title: 'What is in the system',
    inputs: [
      { key: 'workflows', label: 'Workflows', hint: 'A job someone does from start to finish: raise an invoice, close the month', max: 2000 },
      { key: 'reports', label: 'Reports still in use', max: 5000 },
      { key: 'tables', label: 'Tables to move', max: 5000 },
    ],
  },
  {
    title: 'Hours for one of each',
    inputs: [
      { key: 'hoursPerWorkflow', label: 'Per workflow', hint: 'Screens, rules, data access and tests', max: 1000 },
      { key: 'hoursPerReport', label: 'Per report', max: 500 },
      { key: 'hoursPerTable', label: 'Per table', hint: 'Mapping, load script and checks', max: 500 },
    ],
  },
  {
    title: 'Allowances, in percent',
    inputs: [
      { key: 'discovery', label: 'Finding the rules', hint: 'Added to workflows. Use 0 if there is a specification you trust', max: 300 },
      { key: 'parallelRun', label: 'Parallel run and cutover', max: 300 },
      { key: 'contingency', label: 'Contingency', hint: 'The distance from the low figure to the high one', max: 300 },
    ],
  },
  {
    title: 'Who does it',
    inputs: [
      { key: 'engineers', label: 'Engineers', max: 50 },
      { key: 'hoursPerWeek', label: 'Hours a week, each', max: 60 },
      { key: 'rate', label: 'Hourly rate', hint: 'Any currency. Leave at 0 to skip cost', max: 10000 },
    ],
  },
];

const n = (value: number) => value.toLocaleString('en-US');
const range = ([low, high]: [number, number]) => (low === high ? n(low) : `${n(low)} to ${n(high)}`);

/** Works out effort, duration and cost from the reader's own counts and assumptions. */
export default function MigrationEstimator() {
  // Kept as typed, so a field can be empty while it is being edited
  const [draft, setDraft] = useState<Record<keyof Scope, string>>(
    () => Object.fromEntries(Object.entries(DEFAULT_SCOPE).map(([key, value]) => [key, String(value)])) as Record<keyof Scope, string>,
  );
  const [copied, setCopied] = useState('');

  const scope = Object.fromEntries(
    GROUPS.flatMap((group) => group.inputs).map(({ key, max }) => [key, Math.min(Math.max(Number(draft[key]) || 0, 0), max)]),
  ) as unknown as Scope;
  const result = estimate(scope);
  const unit = result.weeks?.[0] === 1 && result.weeks[1] === 1 ? 'week' : 'weeks';
  const longest = Math.max(...result.parts.map((part) => part.hours), 1);

  const summary = [
    'Visual FoxPro migration estimate',
    '',
    ...GROUPS.flatMap(({ title, inputs }) => [
      title,
      ...inputs.filter(({ key }) => key !== 'rate' || scope.rate > 0).map(({ key, label }) => `  ${label}: ${n(scope[key])}`),
      '',
    ]),
    'Result',
    ...result.parts.map((part) => `  ${part.label}: ${n(Math.round(part.hours))} hours`),
    '',
    `Effort: ${range(result.hours)} hours`,
    ...(result.weeks ? [`Duration: ${range(result.weeks)} ${unit}`] : []),
    ...(result.cost ? [`Cost: ${range(result.cost)}`] : []),
  ].join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied('Copied');
    } catch {
      setCopied('Copying was blocked by the browser');
    }
  };

  return (
    <div className="hx-fit hx-card hx-est" data-clarity-mask="True">
      <form className="hx-fit-in" onSubmit={(e) => e.preventDefault()} aria-label="Migration assumptions">
        {GROUPS.map((group) => (
          <fieldset key={group.title}>
            <legend className="hx-cap">{group.title}</legend>
            {group.inputs.map(({ key, label, hint, max }) => (
              <div key={key}>
                <label htmlFor={`est-${key}`}>{label}</label>
                <input
                  id={`est-${key}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={max}
                  step="any"
                  value={draft[key]}
                  aria-describedby={hint && `est-${key}-hint`}
                  onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); setCopied(''); }}
                  // Shows the value the result uses when the typed one is empty or out of range
                  onBlur={() => setDraft({ ...draft, [key]: String(scope[key]) })}
                />
                {hint && <small id={`est-${key}-hint`}>{hint}</small>}
              </div>
            ))}
          </fieldset>
        ))}
      </form>
      <div className="hx-fit-out">
        <div aria-live="polite" aria-atomic="true">
          <p className="hx-cap">Duration</p>
          {result.weeks
            ? <p className="hx-est-big">{range(result.weeks)} <span>{unit}</span></p>
            : <p>Add engineers and hours a week to get a duration.</p>}
          <p className="hx-fit-empty">{range(result.hours)} hours of work{result.cost && <>, costing {range(result.cost)}</>}.</p>
        </div>
        <p className="hx-cap">Where the hours go, before contingency</p>
        <ul className="hx-est-bars">
          {result.parts.map((part) => (
            <li key={part.label}>
              <span>{part.label}</span><span>{n(Math.round(part.hours))}</span>
              <i style={{ width: `${(part.hours / longest) * 100}%` }} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <p className="hx-fit-note">The starting numbers are placeholders, not benchmarks. Price two real workflows, put your own figures in, and the result starts to mean something.</p>
        <div className="hx-actions">
          <a
            className="hx-pill is-solid"
            href={`mailto:${profile.email}`}
            // The figures join the link only on click, so a session recorder never finds them in the page
            onClick={(e) => {
              e.preventDefault();
              trackPortfolioAction('email', 'estimator');
              window.location.assign(`mailto:${profile.email}?subject=${encodeURIComponent('FoxPro migration estimate')}&body=${encodeURIComponent(summary)}`);
            }}
          >
            Email me this scope
          </a>
          <button type="button" className="hx-pill" onClick={copy}>Copy the summary</button>
          <span className="hx-cap" role="status">{copied}</span>
        </div>
      </div>
    </div>
  );
}
