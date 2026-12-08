import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';
import {
  buildDateRange,
  getAdminIdleResources,
  getAdminNoShowRate,
  getAdminQuotaUsage,
  getAdminUtilisation,
  parseAnalyticsFilters,
} from '@/services/adminAnalytics.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const filters = parseAnalyticsFilters(request.url);
  const { start, end, period } = buildDateRange(filters);
  const dateWhere = { startTime: { gte: start, lte: end } };

  const [
    util,
    noShowStats,
    idleResources,
    quotaRows,
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    totalUsers,
    totalResources,
  ] = await Promise.all([
    getAdminUtilisation(filters),
    getAdminNoShowRate(filters),
    getAdminIdleResources(filters),
    getAdminQuotaUsage(filters),
    prisma.booking.count({ where: dateWhere }),
    prisma.booking.count({ where: { ...dateWhere, status: BookingStatus.PENDING } }),
    prisma.booking.count({
      where: {
        ...dateWhere,
        status: {
          in: [
            BookingStatus.CONFIRMED,
            BookingStatus.APPROVED,
            BookingStatus.CHECKED_IN,
            BookingStatus.COMPLETED,
          ],
        },
      },
    }),
    prisma.user.count(),
    prisma.resource.count({ where: { deletedAt: null } }),
  ]);

  const quotaUsage: Record<string, number> = {};
  for (const row of quotaRows) {
    quotaUsage[row.role.toLowerCase()] = row.totalHours;
  }

  return ok({
    period,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    utilisation: {
      booked: util.bookedHours,
      available: util.availableHours,
      utilisation: util.utilisation,
    },
    noShowRate: noShowStats,
    idleResourcesCount: idleResources.length,
    idleResources,
    quotaUsage,
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    noShowCount: noShowStats.noShows,
    totalUsers,
    totalResources,
  });
});
