import test from 'node:test';
import assert from 'node:assert/strict';
import { ApprovalError } from '../src/services/approvalService';
import { validateOperatingHours, getTimeStringInKolkata } from '../src/lib/timezone';

test('ApprovalError sets name=ApprovalError and preserves statusCode', () => {
  const err = new ApprovalError('Outside hours', 400);
  assert.equal(err.name, 'ApprovalError');
  assert.equal(err.statusCode, 400);
  assert.equal(err.message, 'Outside hours');
});

test('validateOperatingHours evaluates Asia/Kolkata regardless of UTC server timezone', () => {
  // 06:30 UTC - 09:30 UTC = 12:00 PM - 03:00 PM IST (inside 08:00 AM - 08:00 PM)
  const start = new Date('2026-12-07T06:30:00.000Z');
  const end = new Date('2026-12-07T09:30:00.000Z');
  assert.equal(getTimeStringInKolkata(start), '12:00');
  assert.equal(getTimeStringInKolkata(end), '15:00');
  const res = validateOperatingHours(start, end, '08:00 AM - 08:00 PM');
  assert.equal(res.valid, true);
});
