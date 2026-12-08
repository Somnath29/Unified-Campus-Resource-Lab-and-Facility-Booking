import { prisma } from '@/lib/prisma';
import { BookingStatus, ResourceCategory } from '@prisma/client';

export type AnalyticsPeriod = 'month' | '7d' | '30d' | 'custom';

export interface AdminAnalyticsFilters {
  departmentId?: string;
  category?: string;
  period?: AnalyticsPeriod;
  startDate?: string;
  endDate?: string;
}

export function parseAnalyticsFilters(url: string): AdminAnalyticsFilters {
  const { searchParams } = new URL(url);
  const rawPeriod = searchParams.get('period') as AnalyticsPeriod | null;
  const period: AnalyticsPeriod =
    rawPeriod === '7d' || rawPeriod === '30d' || rawPeriod === 'month' || rawPeriod === 'custom'
      ? rawPeriod
      : searchParams.get('startDate') || searchParams.get('endDate')
      ? 'custom'
      : 'month';

  return {
    departmentId: searchParams.get('departmentId') || undefined,
    category: searchParams.get('category') || undefined,
    period,
    startDate: searchParams.get('startDate') || undefined,
    endDate: searchParams.get('endDate') || undefined,
  };
}

function getKolkataParts(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return {
    year: parseInt(get('year'), 10),
    month: parseInt(get('month'), 10),
    day: parseInt(get('day'), 10),
    hour: parseInt(get('hour'), 10) % 24,
  };
}

export function buildDateRange(filters: AdminAnalyticsFilters, nowInput = new Date()) {
  const now = nowInput;
  const period = filters.period || (filters.startDate || filters.endDate ? 'custom' : 'month');

  let start: Date;
  let end: Date;

  if (period === 'custom' && (filters.startDate || filters.endDate)) {
    start = filters.startDate
      ? new Date(
          filters.startDate.includes('T')
            ? filters.startDate
            : `${filters.startDate}T00:00:00+05:30`
        )
      : new Date(now.getTime() - 30 * 86400000);
    end = filters.endDate
      ? new Date(
          filters.endDate.includes('T')
            ? filters.endDate
            : `${filters.endDate}T23:59:59.999+05:30`
        )
      : now;
  } else if (period === '7d') {
    end = now;
    start = new Date(now.getTime() - 7 * 86400000);
  } else if (period === '30d') {
    end = now;
    start = new Date(now.getTime() - 30 * 86400000);
  } else {
    // Current calendar month in Asia/Kolkata (includes today's & upcoming month bookings)
    const kp = getKolkataParts(now);
    const mm = String(kp.month).padStart(2, '0');
    const lastDay = new Date(kp.year, kp.month, 0).getDate();
    start = new Date(`${kp.year}-${mm}-01T00:00:00+05:30`);
    end = new Date(`${kp.year}-${mm}-${String(lastDay).padStart(2, '0')}T23:59:59.999+05:30`);
  }

  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
  return { start, end, days, period };
}

async function fetchFilteredResourcesAndBookings(filters: AdminAnalyticsFilters) {
  const { start, end, days, period } = buildDateRange(filters);

  const resourceWhere: any = { deletedAt: null };
  if (filters.departmentId) {
    resourceWhere.department = { contains: filters.departmentId, mode: 'insensitive' };
  }
  if (filters.category) {
    resourceWhere.category = filters.category as ResourceCategory;
  }

  const resources = await prisma.resource.findMany({
    where: resourceWhere,
    orderBy: { name: 'asc' },
  });

  const resourceIds = resources.map((r) => r.id);
  const bookings =
    resourceIds.length === 0
      ? []
      : await prisma.booking.findMany({
          where: {
            resourceId: { in: resourceIds },
            startTime: { gte: start, lte: end },
          },
          include: {
            user: { select: { id: true, role: true } },
            resource: { select: { id: true, name: true, code: true, category: true, department: true } },
          },
        });

  return { resources, bookings, days, start, end, period };
}

export const ACTIVE_UTIL_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.APPROVED,
  BookingStatus.CHECKED_IN,
  BookingStatus.COMPLETED,
];

export function computeUtilisationMetrics(
  resources: Array<{ id: string; name: string; code: string }>,
  bookings: Array<{ resourceId: string; status: BookingStatus; startTime: Date; endTime: Date }>,
  days: number
) {
  // Standard 12h/day campus operating window across active resources
  const availableHours = resources.length * days * 12;
  const hoursByResource = new Map<string, number>();
  let bookedHours = 0;

  for (const b of bookings) {
    if (!ACTIVE_UTIL_STATUSES.includes(b.status)) continue;
    const dur = Math.max(0, (b.endTime.getTime() - b.startTime.getTime()) / 3600000);
    bookedHours += dur;
    hoursByResource.set(b.resourceId, (hoursByResource.get(b.resourceId) || 0) + dur);
  }

  const roundedBooked = Math.round(bookedHours * 10) / 10;
  const utilisation =
    availableHours > 0 ? Math.min(100, Math.round((bookedHours / availableHours) * 100)) : 0;

  const byResource = resources.map((r) => {
    const resHours = Math.round((hoursByResource.get(r.id) || 0) * 10) / 10;
    const resAvail = days * 12;
    return {
      id: r.id,
      name: r.name,
      code: r.code,
      bookedHours: resHours,
      availableHours: resAvail,
      utilisation: resAvail > 0 ? Math.min(100, Math.round((resHours / resAvail) * 100)) : 0,
    };
  });

  return {
    utilisation,
    bookedHours: roundedBooked,
    availableHours,
    byResource,
  };
}

export function computeNoShowMetrics(bookings: Array<{ status: BookingStatus }>) {
  // Eligible finished bookings where check-in/no-show outcome was evaluated
  const eligible = bookings.filter(
    (b) => b.status === BookingStatus.COMPLETED || b.status === BookingStatus.NO_SHOW
  );
  const noShows = eligible.filter((b) => b.status === BookingStatus.NO_SHOW).length;
  const total = eligible.length;
  const rate = total > 0 ? Math.round((noShows / total) * 1000) / 10 : 0;
  return { rate, noShows, total };
}

export async function getAdminUtilisation(filters: AdminAnalyticsFilters) {
  const { resources, bookings, days, start, end, period } =
    await fetchFilteredResourcesAndBookings(filters);
  const metrics = computeUtilisationMetrics(resources, bookings, days);
  return {
    ...metrics,
    period,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  };
}

export async function getAdminNoShowRate(filters: AdminAnalyticsFilters) {
  const { bookings } = await fetchFilteredResourcesAndBookings(filters);
  return computeNoShowMetrics(bookings);
}

export async function getAdminPeakHours(filters: AdminAnalyticsFilters) {
  const { bookings } = await fetchFilteredResourcesAndBookings(filters);
  const counts = new Array(24).fill(0);

  for (const b of bookings) {
    if (!ACTIVE_UTIL_STATUSES.includes(b.status)) continue;
    const startH = getKolkataParts(b.startTime).hour;
    const endH = getKolkataParts(b.endTime).hour;
    for (let h = startH; h <= endH && h < 24; h++) {
      counts[h] += 1;
    }
  }

  const hours = [];
  for (let h = 8; h <= 20; h++) {
    if (counts[h] > 0) {
      hours.push({ hour: h, bookings: counts[h] });
    }
  }
  hours.sort((a, b) => b.bookings - a.bookings);
  return hours;
}

export async function getAdminIdleResources(filters: AdminAnalyticsFilters) {
  const util = await getAdminUtilisation(filters);
  // Idle resources = active resources with zero qualifying booked hours in the period
  return util.byResource
    .filter((r) => r.bookedHours === 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getResourceBookingRanking(filters: AdminAnalyticsFilters, order: 'top' | 'bottom') {
  const { resources, bookings } = await fetchFilteredResourcesAndBookings(filters);
  const stats = new Map<string, { bookings: number; bookedHours: number }>();

  for (const r of resources) {
    stats.set(r.id, { bookings: 0, bookedHours: 0 });
  }
  for (const b of bookings) {
    if (!ACTIVE_UTIL_STATUSES.includes(b.status)) continue;
    const entry = stats.get(b.resourceId);
    if (!entry) continue;
    entry.bookings += 1;
    entry.bookedHours += Math.max(0, (b.endTime.getTime() - b.startTime.getTime()) / 3600000);
  }

  const list = resources.map((r) => {
    const s = stats.get(r.id)!;
    return {
      id: r.id,
      resourceName: r.name,
      name: r.name,
      code: r.code,
      category: r.category,
      department: r.department,
      bookings: s.bookings,
      bookedHours: Math.round(s.bookedHours * 10) / 10,
    };
  });

  if (order === 'top') {
    const withBookings = list.filter((item) => item.bookings > 0);
    withBookings.sort((a, b) => b.bookings - a.bookings || b.bookedHours - a.bookedHours);
    return withBookings.slice(0, 10);
  }

  list.sort((a, b) => a.bookings - b.bookings || a.bookedHours - b.bookedHours);
  return list.slice(0, 10);
}

export async function getAdminTopResources(filters: AdminAnalyticsFilters) {
  return getResourceBookingRanking(filters, 'top');
}

export async function getAdminBottomResources(filters: AdminAnalyticsFilters) {
  return getResourceBookingRanking(filters, 'bottom');
}

export async function getAdminQuotaUsage(filters: AdminAnalyticsFilters) {
  const { bookings } = await fetchFilteredResourcesAndBookings(filters);
  const byRole: Record<string, { totalHours: number; bookingsCount: number; users: Set<string> }> = {};

  for (const b of bookings) {
    if (!ACTIVE_UTIL_STATUSES.includes(b.status)) continue;
    const role = b.user?.role || 'STUDENT';
    if (!byRole[role]) {
      byRole[role] = { totalHours: 0, bookingsCount: 0, users: new Set() };
    }
    byRole[role].totalHours += Math.max(0, (b.endTime.getTime() - b.startTime.getTime()) / 3600000);
    byRole[role].bookingsCount += 1;
    byRole[role].users.add(b.userId);
  }

  return Object.entries(byRole).map(([role, d]) => ({
    role,
    totalHours: Math.round(d.totalHours * 10) / 10,
    bookingsCount: d.bookingsCount,
    uniqueUsers: d.users.size,
    avgHoursPerUser: d.users.size > 0 ? Math.round((d.totalHours / d.users.size) * 10) / 10 : 0,
  }));
}
