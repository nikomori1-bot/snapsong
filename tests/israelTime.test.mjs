import assert from 'node:assert/strict';
import { test } from 'node:test';
import { israelDate, israelHourOn, israelWeekStart } from '../src/lib/israelTime.ts';

test('matches the real time-zone database for every hour of 2026-2028', () => {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' });
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2029, 0, 1); t += 3600_000) {
    assert.equal(israelDate(new Date(t)), fmt.format(t), new Date(t).toISOString());
  }
});

test('reminders and weeks', () => {
  assert.equal(israelHourOn(0, 21, new Date('2027-01-05T10:00:00Z')).toISOString(), '2027-01-05T19:00:00.000Z');
  assert.equal(israelHourOn(1, 0, new Date('2027-07-05T10:00:00Z')).toISOString(), '2027-07-05T21:00:00.000Z');
  assert.equal(israelWeekStart('2027-01-05'), '2027-01-03');
});
