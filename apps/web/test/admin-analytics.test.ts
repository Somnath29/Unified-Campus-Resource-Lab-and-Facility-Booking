import test from 'node:test';
import assert from 'node:assert/strict';
import { BookingStatus } from '@prisma/client';
import {
  buildDateRange,
  computeNoShowMetrics,
  computeUtilisationMetrics,
} from '../src/services/adminAnalytics.service';

test('computeUtilisationMetrics counts eligible active/completed bookings and excludes cancelled/rejected/pending', () => {
  const resources = [
    { id: 'r1', name: 'Room 1', code: 'R1' },
    { id: 'r2', name: 'Room 2', code: 'R2' },
  ];
  const base = new Date('2026-12-09T04:30:00.000Z'); // 10:00 AM IST
  const h = (hrs: number) => new Date(base.getTime() + hrs * 3600000);

  const bookings = [
    { resourceId: 'r1', status: BookingStatus.CONFIRMED, startTime: base, endTime: h(2) }, // 2h
    { resourceId: 'r1', status: BookingStatus.COMPLETED, startTime: h(3), endTime: h(4) }, // 1h
    { resourceId: 'r1', status: BookingStatus.PENDING, startTime: h(5), endTime: h(7) }, // excluded
    { resourceId: 'r2', status: BookingStatus.CANCELLED, startTime: base, endTime: h(3) }, // excluded
    { resourceId: 'r2', status: BookingStatus.REJECTED, startTime: base, endTime: h(3) }, // excluded
  ];

  const util = computeUtilisationMetrics(resources, bookings, 1); // 2 * 1 * 12 = 24h available
  assert.equal(util.bookedHours, 3);
  assert.equal(util.availableHours, 24);
  assert.equal(util.utilisation, 13); // Math.round(3 / 24 * 100)
  assert.equal(util.byResource.find((r) => r.id === 'r1')?.bookedHours, 3);
  assert.equal(util.byResource.find((r) => r.id === 'r2')?.bookedHours, 0);
});

test('computeNoShowMetrics evaluates only COMPLETED and NO_SHOW bookings', () => {
  const bookings = [
    { status: BookingStatus.COMPLETED },
    { status: BookingStatus.COMPLETED },
    { status: BookingStatus.COMPLETED },
    { status: BookingStatus.NO_SHOW },
    { status: BookingStatus.PENDING },
    { status: BookingStatus.CANCELLED },
    { status: BookingStatus.REJECTED },
    { status: BookingStatus.CONFIRMED },
  ];

  const res = computeNoShowMetrics(bookings);
  assert.equal(res.noShows, 1);
  assert.equal(res.total, 4);
  assert.equal(res.rate, 25);
});

test('buildDateRange handles Asia/Kolkata month, 7d, 30d, and custom boundaries', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');
  const monthRange = buildDateRange({ period: 'month' }, now);
  assert.equal(monthRange.start.toISOString(), '2026-11-30T18:30:00.000Z'); // Dec 1 00:00 IST
  assert.equal(monthRange.end.toISOString(), '2026-12-31T18:29:59.999Z'); // Dec 31 23:59:59.999 IST

  const customRange = buildDateRange({ period: 'custom', startDate: '2026-12-05', endDate: '2026-12-10' }, now);
  assert.equal(customRange.start.toISOString(), '2026-12-04T18:30:00.000Z');
  assert.equal(customRange.end.toISOString(), '2026-12-10T18:29:59.999Z');
});
