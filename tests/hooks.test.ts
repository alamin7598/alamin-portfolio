/** Modules built side by side meet in the calendar and the Overview cards (api/_lib/moduleHooks.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../api/_lib/moduleHooks.js';
import { CALENDAR_SOURCES, calendarData } from '../api/_lib/calendar.js';
import { PIPELINE_HOOKS } from '../api/_lib/pipeline.js';

test('programs, fees, AMC plans and team tasks feed the calendar; fees feed the Overview card', async () => {
  const ids = CALENDAR_SOURCES.map(s => s.id);
  for (const id of ['bookings', 'renewals', 'invoices', 'programs', 'fees', 'amc', 'assignments']) assert.ok(ids.includes(id), id);
  assert.equal(typeof PIPELINE_HOOKS.feesDue, 'function');
  const due = await PIPELINE_HOOKS.feesDue!('2031-01-15');
  assert.ok(due && typeof due.count === 'number');
  const r = await calendarData({ from: '2031-01-01', to: '2031-01-31', today: '2031-01-15' });
  assert.ok(Array.isArray(r.events));
});
