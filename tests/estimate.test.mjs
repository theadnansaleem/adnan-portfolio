import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SCOPE, estimate } from '../src/lib/estimate.ts';

test('adds discovery to workflows, the parallel run to everything, and contingency to the high end', () => {
  const result = estimate({ workflows: 10, hoursPerWorkflow: 20, reports: 5, hoursPerReport: 10, tables: 10, hoursPerTable: 5, discovery: 50, parallelRun: 25, contingency: 40, engineers: 2, hoursPerWeek: 25, rate: 100 });
  // 200 + 100 + 50 + 50 = 400, plus 25% = 500, plus 40% = 700
  assert.deepEqual(result.hours, [500, 700]);
  assert.deepEqual(result.weeks, [10, 14]);
  assert.deepEqual(result.cost, [50000, 70000]);
});

test('an empty scope or team never divides by zero', () => {
  const zero = Object.fromEntries(Object.keys(DEFAULT_SCOPE).map((key) => [key, 0]));
  assert.equal(estimate(zero).weeks, null);
  // 110 hours at 10 a week is 11 weeks, not 12 from a rounding error
  assert.deepEqual(estimate({ ...zero, workflows: 10, hoursPerWorkflow: 10, contingency: 10, engineers: 1, hoursPerWeek: 10 }).weeks, [10, 11]);
  assert.equal(estimate({ ...DEFAULT_SCOPE, engineers: 0 }).weeks, null);
  assert.equal(estimate(DEFAULT_SCOPE).cost, null);
});
