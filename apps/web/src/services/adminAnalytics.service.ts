import { prisma } from '@/lib/prisma';
import { BookingStatus, ResourceCategory } from '@prisma/client';

export interface AdminAnalyticsFilters {
  departmentId?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
}

export function parseAnalyticsFilters(url: string): AdminAnalyticsFilters {
  const { searchParams } = new URL(url);
  return {
    departmentId: searchParams.get('departmentId') || undefined,
    category: searchParams.get('category') || undefined,
    startDate: searchParams.get('startDate') || undefined,
    endDate: searchParams.get('endDate') || undefined,
  };
}

function buildDateRange(filters: AdminAnalyticsFilters) {
  const now = new Date();
  const end = filters.endDate ? new Date(filters.endDate) : now;
  const start = filters.startDate
    ? new Date(filters.startDate)
    : new Date(end.getTime() - 30 * 86400000);
  const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
  return { start, end, days };
}

async function fetchFilteredResourcesAndBookings(filters: AdminAnalyticsFilters) {
  const { start, end, days } = buildDateRange(filters);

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

  return { resources, bookings, days };
}

const ACTIVE_UTIL_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.CHECKED_IN,
  BookingStatus.COMPLETED,
  BookingStatus.NO_SHOW,
];

export async function getAdminUtilisation(filters: AdminAnalyticsFilters) {
  const { resources, bookings, days } = await fetchFilteredResourcesAndBookings(filters);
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

export async function getAdminNoShowRate(filters: AdminAnalyticsFilters) {
  const { bookings } = await fetchFilteredResourcesAndBookings(filters);
  const relevant = bookings.filter(
    (b) => b.status !== BookingStatus.PENDING && b.status !== BookingStatus.CANCELLED
  );
  const noShows = relevant.filter((b) => b.status === BookingStatus.NO_SHOW).length;
  const total = relevant.length;
  const rate = total > 0 ? Math.round((noShows / total) * 100) : 0;
  return { rate, noShows, total };
}

export async function getAdminPeakHours(filters: AdminAnalyticsFilters) {
  const { bookings } = await fetchFilteredResourcesAndBookings(filters);
  const counts = new Array(24).fill(0);

  for (const b of bookings) {
    if (!ACTIVE_UTIL_STATUSES.includes(b.status)) continue;
    const startH = b.startTime.getHours();
    const endH = b.endTime.getHours();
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
  return util.byResource
    .filter((r) => r.utilisation < 20)
    .sort((a, b) => a.utilisation - b.utilisation);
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

  list.sort((a, b) => (order === 'top' ? b.bookings - a.bookings : a.bookings - b.bookings));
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
